#import <AVFoundation/AVFoundation.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>
#include <stdio.h>

API_AVAILABLE(macos(15.0))
@interface LotseAudioCapture : NSObject <SCStreamOutput, SCStreamDelegate>
@property (strong) SCStream *stream;
@property (strong) AVAssetWriter *writer;
@property (strong) AVAssetWriterInput *systemInput;
@property (strong) AVAssetWriterInput *microphoneInput;
@property (strong) dispatch_queue_t samples;
@property CMTime sessionStart;
@property BOOL hasSystemAudio;
@property BOOL hasMicrophone;
@property BOOL failed;
@property BOOL interrupted;
@property BOOL finalizing;
@end

@implementation LotseAudioCapture
- (void)stream:(SCStream *)stream didStopWithError:(NSError *)error {
    dispatch_async(self.samples, ^{ self.interrupted = YES; });
}

- (void)stream:(SCStream *)stream didOutputSampleBuffer:(CMSampleBufferRef)sample ofType:(SCStreamOutputType)type {
    if (self.failed || self.finalizing || !CMSampleBufferDataIsReady(sample) || CMSampleBufferGetNumSamples(sample) == 0) return;
    BOOL microphone = type == SCStreamOutputTypeMicrophone;
    AVAssetWriterInput *input = microphone ? self.microphoneInput : self.systemInput;
    CMTime timestamp = CMSampleBufferGetPresentationTimeStamp(sample);
    if (!CMTIME_IS_NUMERIC(timestamp)) return;
    if (self.writer.status == AVAssetWriterStatusUnknown) {
        if (![self.writer startWriting]) { self.failed = YES; return; }
        self.sessionStart = timestamp;
        [self.writer startSessionAtSourceTime:timestamp];
    }
    if (CMTimeCompare(timestamp, self.sessionStart) < 0 || !input.readyForMoreMediaData) return;
    if (![input appendSampleBuffer:sample]) { self.failed = YES; return; }
    if (microphone) self.hasMicrophone = YES;
    else self.hasSystemAudio = YES;
}
@end

static id activeCapture;

static NSURL *fileURL(const char *path) {
    return [NSURL fileURLWithFileSystemRepresentation:path isDirectory:NO relativeToURL:nil];
}

static AVAssetWriterInput *audioInput(NSInteger channels) {
    AVAssetWriterInput *input = [AVAssetWriterInput assetWriterInputWithMediaType:AVMediaTypeAudio outputSettings:@{
        AVFormatIDKey: @(kAudioFormatMPEG4AAC), AVSampleRateKey: @48000,
        AVNumberOfChannelsKey: @(channels), AVEncoderBitRateKey: @(channels == 1 ? 64000 : 128000)
    }];
    input.expectsMediaDataInRealTime = YES;
    return input;
}

const char *lotse_audio_start(const char *path) {
    @autoreleasepool {
        if (@available(macOS 15.0, *)) {
            if (activeCapture) return "An audio recording is already running.";
            __block BOOL microphoneAllowed = NO;
            dispatch_semaphore_t microphoneReady = dispatch_semaphore_create(0);
            [AVCaptureDevice requestAccessForMediaType:AVMediaTypeAudio completionHandler:^(BOOL granted) {
                microphoneAllowed = granted;
                dispatch_semaphore_signal(microphoneReady);
            }];
            dispatch_semaphore_wait(microphoneReady, DISPATCH_TIME_FOREVER);
            if (!microphoneAllowed) return "Allow microphone access in System Settings to record both sources.";
            if (![AVCaptureDevice defaultDeviceWithMediaType:AVMediaTypeAudio]) return "No microphone is available.";

            __block SCDisplay *display;
            __block NSError *displayError;
            dispatch_semaphore_t displayReady = dispatch_semaphore_create(0);
            [SCShareableContent getShareableContentExcludingDesktopWindows:YES onScreenWindowsOnly:YES completionHandler:^(SCShareableContent *content, NSError *error) {
                displayError = error;
                display = content.displays.firstObject;
                dispatch_semaphore_signal(displayReady);
            }];
            dispatch_semaphore_wait(displayReady, DISPATCH_TIME_FOREVER);
            if (displayError) {
                static _Thread_local char message[1024];
                snprintf(message, sizeof(message), "Could not access screen capture (%s, %ld): %s",
                    displayError.domain.UTF8String, (long)displayError.code, displayError.localizedDescription.UTF8String);
                return message;
            }
            if (!display) return "System audio is unavailable because macOS returned no display.";

            LotseAudioCapture *capture = [LotseAudioCapture new];
            capture.samples = dispatch_queue_create("lotse.audio.samples", DISPATCH_QUEUE_SERIAL);
            capture.writer = [AVAssetWriter assetWriterWithURL:fileURL(path) fileType:AVFileTypeQuickTimeMovie error:NULL];
            capture.systemInput = audioInput(2);
            capture.microphoneInput = audioInput(1);
            if (![capture.writer canAddInput:capture.systemInput] || ![capture.writer canAddInput:capture.microphoneInput]) return "Could not prepare both audio tracks.";
            [capture.writer addInput:capture.systemInput];
            [capture.writer addInput:capture.microphoneInput];

            SCStreamConfiguration *configuration = [SCStreamConfiguration new];
            configuration.capturesAudio = YES;
            configuration.captureMicrophone = YES;
            configuration.sampleRate = 48000;
            configuration.channelCount = 2;
            SCContentFilter *filter = [[SCContentFilter alloc] initWithDisplay:display excludingWindows:@[]];
            capture.stream = [[SCStream alloc] initWithFilter:filter configuration:configuration delegate:capture];
            if (![capture.stream addStreamOutput:capture type:SCStreamOutputTypeAudio sampleHandlerQueue:capture.samples error:NULL]) return "Could not connect system audio.";
            if (![capture.stream addStreamOutput:capture type:SCStreamOutputTypeMicrophone sampleHandlerQueue:capture.samples error:NULL]) {
                [capture.stream removeStreamOutput:capture type:SCStreamOutputTypeAudio error:NULL];
                return "Could not connect microphone audio.";
            }

            __block BOOL started;
            dispatch_semaphore_t ready = dispatch_semaphore_create(0);
            [capture.stream startCaptureWithCompletionHandler:^(NSError *error) {
                started = error == nil;
                dispatch_semaphore_signal(ready);
            }];
            dispatch_semaphore_wait(ready, DISPATCH_TIME_FOREVER);
            if (!started) {
                [capture.stream removeStreamOutput:capture type:SCStreamOutputTypeAudio error:NULL];
                [capture.stream removeStreamOutput:capture type:SCStreamOutputTypeMicrophone error:NULL];
                return "Could not start recording. Check microphone and system audio permissions.";
            }
            activeCapture = capture;
            return NULL;
        }
        return "Audio recordings require macOS 15 or later.";
    }
}

const char *lotse_audio_stop(int *interrupted) {
    @autoreleasepool {
        if (@available(macOS 15.0, *)) {
            LotseAudioCapture *capture = activeCapture;
            if (!capture) return "No audio recording is running.";
            activeCapture = nil;
            dispatch_semaphore_t stopped = dispatch_semaphore_create(0);
            [capture.stream stopCaptureWithCompletionHandler:^(NSError *error) {
                if (error) dispatch_async(capture.samples, ^{ capture.interrupted = YES; });
                dispatch_semaphore_signal(stopped);
            }];
            dispatch_semaphore_wait(stopped, DISPATCH_TIME_FOREVER);
            __block BOOL hasBoth;
            dispatch_sync(capture.samples, ^{
                capture.finalizing = YES;
                *interrupted = capture.interrupted;
                hasBoth = !capture.failed && capture.hasSystemAudio && capture.hasMicrophone && capture.writer.status == AVAssetWriterStatusWriting;
                if (hasBoth) {
                    [capture.systemInput markAsFinished];
                    [capture.microphoneInput markAsFinished];
                } else {
                    [capture.writer cancelWriting];
                }
            });
            [capture.stream removeStreamOutput:capture type:SCStreamOutputTypeAudio error:NULL];
            [capture.stream removeStreamOutput:capture type:SCStreamOutputTypeMicrophone error:NULL];
            if (!hasBoth) return "The recording was interrupted or did not receive audio from both sources.";
            [capture.writer finishWritingWithCompletionHandler:^{ dispatch_semaphore_signal(stopped); }];
            dispatch_semaphore_wait(stopped, DISPATCH_TIME_FOREVER);
            if (capture.writer.status == AVAssetWriterStatusCompleted) return NULL;
            return "Could not finish saving the recording.";
        }
        return "Audio recordings require macOS 15 or later.";
    }
}

const char *lotse_audio_export(const char *source, const char *target, double offset, double length, double *duration) {
    @autoreleasepool {
        if (@available(macOS 12.0, *)) {
        AVURLAsset *asset = [AVURLAsset URLAssetWithURL:fileURL(source) options:@{ AVURLAssetPreferPreciseDurationAndTimingKey: @YES }];
        *duration = CMTimeGetSeconds(asset.duration);
        if (!isfinite(*duration) || *duration <= 0) return "The recording has no audio duration.";
        __block NSArray<AVAssetTrack *> *tracks;
        dispatch_semaphore_t tracksReady = dispatch_semaphore_create(0);
        [asset loadTracksWithMediaType:AVMediaTypeAudio completionHandler:^(NSArray<AVAssetTrack *> *loaded, NSError *error) {
            tracks = error ? nil : loaded;
            dispatch_semaphore_signal(tracksReady);
        }];
        dispatch_semaphore_wait(tracksReady, DISPATCH_TIME_FOREVER);
        if (tracks.count == 0) return "The recording has no audio tracks.";
        AVAsset *exportAsset = asset;
        AVMutableAudioMix *mix = nil;
        if (tracks.count > 1) {
            AVMutableComposition *composition = [AVMutableComposition composition];
            NSMutableArray *mixInputs = [NSMutableArray array];
            for (AVAssetTrack *track in tracks) {
                AVMutableCompositionTrack *destination = [composition addMutableTrackWithMediaType:AVMediaTypeAudio preferredTrackID:kCMPersistentTrackID_Invalid];
                CMTimeRange range = track.timeRange;
                if (![destination insertTimeRange:range ofTrack:track atTime:range.start error:NULL]) return "Could not align both audio tracks.";
                AVMutableAudioMixInputParameters *input = [AVMutableAudioMixInputParameters audioMixInputParametersWithTrack:destination];
                [input setVolume:1.0 / tracks.count atTime:kCMTimeZero];
                [mixInputs addObject:input];
            }
            mix = [AVMutableAudioMix audioMix];
            mix.inputParameters = mixInputs;
            exportAsset = composition;
        }
        AVAssetExportSession *export = [AVAssetExportSession exportSessionWithAsset:exportAsset presetName:AVAssetExportPresetAppleM4A];
        if (!export) return "Could not prepare the audio export.";
        export.audioMix = mix;
        export.outputURL = fileURL(target);
        export.outputFileType = AVFileTypeAppleM4A;
        if (length > 0) {
            CMTime start = CMTimeMakeWithSeconds(offset, 48000);
            CMTime end = CMTimeMinimum(asset.duration, CMTimeAdd(start, CMTimeMakeWithSeconds(length, 48000)));
            export.timeRange = CMTimeRangeFromTimeToTime(start, end);
        }
        dispatch_semaphore_t ready = dispatch_semaphore_create(0);
        [export exportAsynchronouslyWithCompletionHandler:^{ dispatch_semaphore_signal(ready); }];
        dispatch_semaphore_wait(ready, DISPATCH_TIME_FOREVER);
        return export.status == AVAssetExportSessionStatusCompleted ? NULL : "Could not export the mixed audio.";
        }
        return "Audio export requires macOS 12 or later.";
    }
}
