import {
  GIF_SIZES,
  gifSize,
  isGifSizeAvailable,
  originalLabel,
  type GifSizeId,
  type Size,
} from "../gifSize";

type Props = {
  photo: Size;
  value: GifSizeId;
  onChange: (id: GifSizeId) => void;
  disabled: boolean;
};

const SizePicker = ({ photo, value, onChange, disabled }: Props) => (
  <fieldset className="size-picker" disabled={disabled}>
    <legend>GIF size</legend>
    <div className="size-options">
      {GIF_SIZES.map(({ id, label: name }) => {
        const label = id === "original" ? originalLabel(photo) : name;
        const { width, height } = gifSize(photo, id);
        const available = isGifSizeAvailable(photo, id);
        return (
          <label key={id} className={`size-option${available ? "" : " unavailable"}`}>
            <input
              type="radio"
              name="gif-size"
              value={id}
              checked={value === id}
              disabled={!available}
              aria-label={`${label}, ${available ? `${width}×${height}` : "bigger than the photo"}`}
              onChange={() => onChange(id)}
            />
            <span className="size-name">{label}</span>
            <span className="size-dims">{available ? `${width}×${height}` : "too big"}</span>
          </label>
        );
      })}
    </div>
  </fieldset>
);

export default SizePicker;
