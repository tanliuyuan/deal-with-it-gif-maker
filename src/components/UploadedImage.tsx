import { forwardRef } from "react";

type Props = { src?: string; onLoad: () => void };

/** The photo in the editor, shown as large as fits (see `.uploaded-photo` in App.css). */
const UploadedImage = forwardRef<HTMLImageElement, Props>((props, ref) => {
  return (
    <img
      alt="UploadedImage"
      className="uploaded-photo"
      ref={ref}
      src={props.src}
      onLoad={props.onLoad}
    />
  );
});
UploadedImage.displayName = "UploadedImage";

export default UploadedImage;
