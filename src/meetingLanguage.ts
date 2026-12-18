import { fileStore } from "./fileStore";

export const meetingLanguagePreference = "chaoticreview.audio-recording-language";
const languageNames = new Intl.DisplayNames(undefined, { type: "language" });

export function meetingLanguageName(locale: string) {
  return languageNames.of(locale) ?? locale;
}

export function meetingLanguage(languages: string[]) {
  return (
    [fileStore.getItem(meetingLanguagePreference), navigator.language].find(
      (locale) => locale && languages.includes(locale),
    ) ??
    languages.find((locale) => locale.split("-")[0] === navigator.language.split("-")[0]) ??
    languages.find((locale) => locale === "en-US") ??
    languages[0] ??
    ""
  );
}
