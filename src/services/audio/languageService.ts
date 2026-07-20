import { franc } from "franc";

export class LanguageService {

  detect(text: string): string {

    const lang = franc(text);

    switch (lang) {

      case "spa":
        return "es";

      case "eng":
        return "en";

      default:
        return "unknown";
    }
  }

}