import { forwardRef } from "react";

type Props = { src?: string; width: number; onLoad: () => void };

const UploadedImage = forwardRef<HTMLImageElement, Props>((props, ref) => {
  return (
    <img
      alt="UploadedImage"
      className="img-fluid"
      ref={ref}
      src={props.src}
      width={props.width}
      onLoad={props.onLoad}
      style={{ display: "block" }}
    />
  );
});
UploadedImage.displayName = "UploadedImage";

export default UploadedImage;
