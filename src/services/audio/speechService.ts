import { LanguageService } from "./languageService";

export class SpeechService {

  private languageService =
    new LanguageService();

  processText(text: string) {

    return {

      text,

      language:
        this.languageService.detect(text)
    };
  }
}

export const speechService =
  new SpeechService();