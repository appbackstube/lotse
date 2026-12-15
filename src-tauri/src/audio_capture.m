#import <AVFoundation/AVFoundation.h>
#import <CoreAudio/AudioHardwareTapping.h>
#import <CoreAudio/CATapDescription.h>
#import <CoreAudio/CoreAudio.h>
#include <stdio.h>
#include <stdint.h>

typedef void (*LotseAudioSample)(uintptr_t, const void *, int, double);

API_AVAILABLE(macos(14.2))
@interface LotseAudioCapture : NSObject <AVCaptureAudioDataOutputSampleBufferDelegate>
@property (strong) AVCaptureSession *microphoneSession;
@property (strong) AVCaptureAudioDataOutput *microphoneOutput;
@property (strong) id microphoneErrorObserver;
@property AudioObjectID tap;
@property AudioObjectID device;
@property AudioDeviceIOProcID ioProc;
@property BOOL deviceStarted;
@property CMAudioFormatDescriptionRef systemFormat;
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
@property uintptr_t transcription;
@property LotseAudioSample transcriptionSample;
@end

@implementation LotseAudioCapture
- (void)appendSample:(CMSampleBufferRef)sample microphone:(BOOL)microphone {
    if (self.failed || self.finalizing || !CMSampleBufferDataIsReady(sample) || CMSampleBufferGetNumSamples(sample) == 0) return;
    AVAssetWriterInput *input = microphone ? self.microphoneInput : self.systemInput;
    CMTime timestamp = CMSampleBufferGetPresentationTimeStamp(sample);
    if (!CMTIME_IS_NUMERIC(timestamp)) return;
    if (self.writer.status == AVAssetWriterStatusUnknown) {
        if (![self.writer startWriting]) { self.failed = YES; return; }
        self.sessionStart = timestamp;
        [self.writer startSessionAtSourceTime:timestamp];
    }
    if (CMTimeCompare(timestamp, self.sessionStart) < 0) return;
    if (self.transcriptionSample) self.transcriptionSample(self.transcription, sample, microphone, CMTimeGetSeconds(CMTimeSubtract(timestamp, self.sessionStart)));
    if (!input.readyForMoreMediaData) return;
    if (![input appendSampleBuffer:sample]) { self.failed = YES; return; }
    if (microphone) self.hasMicrophone = YES;
    else self.hasSystemAudio = YES;
}

- (void)captureOutput:(AVCaptureOutput *)output didOutputSampleBuffer:(CMSampleBufferRef)sample fromConnection:(AVCaptureConnection *)connection {
    CMClockRef clock = self.microphoneSession.synchronizationClock;
    if (!clock) return;
    CMClockRef hostClock = CMClockGetHostTimeClock();
    if (clock == hostClock) {
        [self appendSample:sample microphone:YES];
        return;
    }
    CMTime timestamp = CMSyncConvertTime(CMSampleBufferGetPresentationTimeStamp(sample), clock, hostClock);
    CMSampleTimingInfo timing = { CMSampleBufferGetDuration(sample), timestamp, kCMTimeInvalid };
    CMItemCount frames = CMSampleBufferGetNumSamples(sample);
    if (!frames || !CMTIME_IS_NUMERIC(timestamp)) return;
    timing.duration = CMTimeMultiplyByRatio(timing.duration, 1, (int32_t)frames);
    CMSampleBufferRef synchronized = NULL;
    if (CMSampleBufferCreateCopyWithNewTiming(kCFAllocatorDefault, sample, 1, &timing, &synchronized) == noErr) {
        [self appendSample:synchronized microphone:YES];
        CFRelease(synchronized);
    } else {
        self.failed = YES;
    }
}
@end

static id activeCapture;

static const char *systemAudioError(const char *operation, OSStatus status) {
    static _Thread_local char message[512];
    snprintf(message, sizeof(message), "Could not %s (Core Audio: %d). Check System Audio Recording Only in System Settings.", operation, (int)status);
    return message;
}

API_AVAILABLE(macos(14.2))
static void stopSources(LotseAudioCapture *capture) {
    if (capture.microphoneErrorObserver) [[NSNotificationCenter defaultCenter] removeObserver:capture.microphoneErrorObserver];
    [capture.microphoneOutput setSampleBufferDelegate:nil queue:NULL];
    [capture.microphoneSession stopRunning];
    BOOL stopFailed = capture.deviceStarted && AudioDeviceStop(capture.device, capture.ioProc) != noErr;
    if (capture.ioProc) AudioDeviceDestroyIOProcID(capture.device, capture.ioProc);
    if (capture.device != kAudioObjectUnknown) AudioHardwareDestroyAggregateDevice(capture.device);
    if (capture.tap != kAudioObjectUnknown) AudioHardwareDestroyProcessTap(capture.tap);
    if (capture.systemFormat) CFRelease(capture.systemFormat);
    dispatch_sync(capture.samples, ^{ capture.interrupted |= stopFailed; });
}

API_AVAILABLE(macos(14.2))
static const char *startSystemAudio(LotseAudioCapture *capture) {
    CATapDescription *description = [[CATapDescription alloc] initStereoGlobalTapButExcludeProcesses:@[]];
    description.name = @"Lotse System Audio";
    description.UUID = [NSUUID UUID];
    description.privateTap = YES;
    AudioObjectID tap = kAudioObjectUnknown;
    OSStatus status = AudioHardwareCreateProcessTap(description, &tap);
    if (status != noErr) return systemAudioError("create the system audio tap", status);
    capture.tap = tap;

    AudioStreamBasicDescription format = {0};
    UInt32 size = sizeof(format);
    AudioObjectPropertyAddress address = { kAudioTapPropertyFormat, kAudioObjectPropertyScopeGlobal, kAudioObjectPropertyElementMain };
    status = AudioObjectGetPropertyData(tap, &address, 0, NULL, &size, &format);
    if (status != noErr) return systemAudioError("read the system audio format", status);
    if (format.mFormatID != kAudioFormatLinearPCM || !format.mBytesPerFrame || format.mSampleRate <= 0) return "Unsupported system audio format.";
    CMAudioFormatDescriptionRef audioFormat = NULL;
    status = CMAudioFormatDescriptionCreate(kCFAllocatorDefault, &format, 0, NULL, 0, NULL, NULL, &audioFormat);
    if (status != noErr) return systemAudioError("prepare the system audio format", status);
    capture.systemFormat = audioFormat;

    NSDictionary *configuration = @{
        @kAudioAggregateDeviceNameKey: description.name,
        @kAudioAggregateDeviceUIDKey: [NSUUID UUID].UUIDString,
        @kAudioAggregateDeviceIsPrivateKey: @YES,
        @kAudioAggregateDeviceTapListKey: @[@{ @kAudioSubTapUIDKey: description.UUID.UUIDString }]
    };
    AudioObjectID device = kAudioObjectUnknown;
    status = AudioHardwareCreateAggregateDevice((__bridge CFDictionaryRef)configuration, &device);
    if (status != noErr) return systemAudioError("create the system audio device", status);
    capture.device = device;

    dispatch_queue_t samples = capture.samples;
    dispatch_semaphore_t pending = dispatch_semaphore_create(32);
    __weak LotseAudioCapture *weakCapture = capture;
    AudioDeviceIOProcID ioProc = NULL;
    status = AudioDeviceCreateIOProcIDWithBlock(&ioProc, device, NULL,
        ^(const AudioTimeStamp *now, const AudioBufferList *input, const AudioTimeStamp *inputTime, AudioBufferList *output, const AudioTimeStamp *outputTime) {
            if (!input->mNumberBuffers || !(inputTime->mFlags & kAudioTimeStampHostTimeValid)) return;
            CMItemCount frames = input->mBuffers[0].mDataByteSize / format.mBytesPerFrame;
            if (!frames || !input->mBuffers[0].mData || dispatch_semaphore_wait(pending, DISPATCH_TIME_NOW) != 0) return;
            CMSampleBufferRef sample = NULL;
            CMTime timestamp = CMClockMakeHostTimeFromSystemUnits(inputTime->mHostTime);
            OSStatus result = CMAudioSampleBufferCreateWithPacketDescriptions(kCFAllocatorDefault, NULL, false, NULL, NULL, audioFormat, frames, timestamp, NULL, &sample);
            if (result == noErr) result = CMSampleBufferSetDataBufferFromAudioBufferList(sample, kCFAllocatorDefault, kCFAllocatorDefault, 0, input);
            if (result == noErr) result = CMSampleBufferSetDataReady(sample);
            dispatch_async(samples, ^{
                LotseAudioCapture *current = weakCapture;
                if (result == noErr) [current appendSample:sample microphone:NO];
                else current.failed = YES;
                if (sample) CFRelease(sample);
                dispatch_semaphore_signal(pending);
            });
        });
    if (status != noErr) return systemAudioError("connect system audio", status);
    capture.ioProc = ioProc;
    status = AudioDeviceStart(device, ioProc);
    if (status != noErr) return systemAudioError("start system audio recording", status);
    capture.deviceStarted = YES;
    return NULL;
}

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

const char *lotse_audio_start(const char *path, uintptr_t transcription, LotseAudioSample transcriptionSample) {
    @autoreleasepool {
        if (@available(macOS 14.2, *)) {
            if (activeCapture) return "An audio recording is already running.";
            __block BOOL microphoneAllowed = NO;
            dispatch_semaphore_t microphoneReady = dispatch_semaphore_create(0);
            [AVCaptureDevice requestAccessForMediaType:AVMediaTypeAudio completionHandler:^(BOOL granted) {
                microphoneAllowed = granted;
                dispatch_semaphore_signal(microphoneReady);
            }];
            dispatch_semaphore_wait(microphoneReady, DISPATCH_TIME_FOREVER);
            if (!microphoneAllowed) return "Allow microphone access in System Settings to record both sources.";
            AVCaptureDevice *microphone = [AVCaptureDevice defaultDeviceWithMediaType:AVMediaTypeAudio];
            if (!microphone) return "No microphone is available.";

            LotseAudioCapture *capture = [LotseAudioCapture new];
            capture.transcription = transcription;
            capture.transcriptionSample = transcriptionSample;
            capture.samples = dispatch_queue_create("lotse.audio.samples", DISPATCH_QUEUE_SERIAL);
            capture.writer = [AVAssetWriter assetWriterWithURL:fileURL(path) fileType:AVFileTypeQuickTimeMovie error:NULL];
            capture.systemInput = audioInput(2);
            capture.microphoneInput = audioInput(1);
            if (![capture.writer canAddInput:capture.systemInput] || ![capture.writer canAddInput:capture.microphoneInput]) return "Could not prepare both audio tracks.";
            [capture.writer addInput:capture.systemInput];
            [capture.writer addInput:capture.microphoneInput];

            capture.microphoneSession = [AVCaptureSession new];
            capture.microphoneOutput = [AVCaptureAudioDataOutput new];
            AVCaptureDeviceInput *microphoneInput = [AVCaptureDeviceInput deviceInputWithDevice:microphone error:NULL];
            if (!microphoneInput || ![capture.microphoneSession canAddInput:microphoneInput] || ![capture.microphoneSession canAddOutput:capture.microphoneOutput]) return "Could not connect microphone audio.";
            [capture.microphoneSession addInput:microphoneInput];
            [capture.microphoneSession addOutput:capture.microphoneOutput];

            const char *error = startSystemAudio(capture);
            if (error) {
                stopSources(capture);
                return error;
            }

            __weak LotseAudioCapture *weakCapture = capture;
            dispatch_queue_t samples = capture.samples;
            capture.microphoneErrorObserver = [[NSNotificationCenter defaultCenter] addObserverForName:AVCaptureSessionRuntimeErrorNotification object:capture.microphoneSession queue:nil usingBlock:^(NSNotification *notification) {
                dispatch_async(samples, ^{ weakCapture.interrupted = YES; });
            }];
            [capture.microphoneOutput setSampleBufferDelegate:capture queue:samples];
            [capture.microphoneSession startRunning];
            if (!capture.microphoneSession.isRunning) {
                stopSources(capture);
                [capture.writer cancelWriting];
                return "Could not start microphone recording.";
            }
            activeCapture = capture;
            return NULL;
        }
        return "Audio recordings require macOS 14.2 or later.";
    }
}

const char *lotse_audio_stop(int *interrupted) {
    @autoreleasepool {
        if (@available(macOS 14.2, *)) {
            LotseAudioCapture *capture = activeCapture;
            if (!capture) return "No audio recording is running.";
            activeCapture = nil;
            dispatch_semaphore_t stopped = dispatch_semaphore_create(0);
            stopSources(capture);
            __block BOOL hasAudio;
            dispatch_sync(capture.samples, ^{
                capture.finalizing = YES;
                *interrupted = capture.interrupted || !capture.hasSystemAudio || !capture.hasMicrophone;
                hasAudio = !capture.failed && (capture.hasSystemAudio || capture.hasMicrophone) && capture.writer.status == AVAssetWriterStatusWriting;
                if (hasAudio) {
                    [capture.systemInput markAsFinished];
                    [capture.microphoneInput markAsFinished];
                } else {
                    [capture.writer cancelWriting];
                }
            });
            if (!hasAudio) return "The recording was interrupted or did not receive audio.";
            [capture.writer finishWritingWithCompletionHandler:^{ dispatch_semaphore_signal(stopped); }];
            dispatch_semaphore_wait(stopped, DISPATCH_TIME_FOREVER);
            if (capture.writer.status == AVAssetWriterStatusCompleted) return NULL;
            return "Could not finish saving the recording.";
        }
        return "Audio recordings require macOS 14.2 or later.";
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
