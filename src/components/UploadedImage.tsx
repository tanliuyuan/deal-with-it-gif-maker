import { forwardRef } from "react";

type Props = { src?: string; width: number };

const UploadedImage = forwardRef<HTMLImageElement, Props>((props, ref) => {
  return (
    <img alt="UploadedImage" className="img-fluid" ref={ref} src={props.src} width={props.width} />
  );
});
UploadedImage.displayName = "UploadedImage";

export default UploadedImage;
