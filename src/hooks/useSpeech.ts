import { useState } from "react";

export function useSpeech() {

  const [listening, setListening] =
    useState(false);

  const startListening = async () => {

  };

  return {
    listening,
    startListening
  };
}