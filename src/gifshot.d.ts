// gifshot ships no types; this covers only the part of its API the app uses.
declare module "gifshot" {
  interface CreateGifOptions {
    images: string[];
    gifWidth?: number;
    gifHeight?: number;
    numFrames?: number;
    numWorkers?: number;
    frameDuration?: number;
    sampleInterval?: number;
  }
  interface CreateGifResult {
    error: boolean;
    errorCode?: string;
    errorMsg?: string;
    image: string;
  }
  const gifshot: {
    createGIF(options: CreateGifOptions, callback: (result: CreateGifResult) => void): void;
  };
  export default gifshot;
}
