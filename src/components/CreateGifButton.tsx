type Props = {
  onClick: () => void;
  disabled: boolean;
  isLoading: boolean;
};

const CreateGifButton = ({ onClick, disabled, isLoading }: Props) => (
  <button className="create-gif-button" onClick={onClick} type="button" disabled={disabled}>
    {isLoading ? (
      <>
        <span style={{ marginRight: "0.5rem" }}>⏳</span>
        Creating GIF...
      </>
    ) : (
      <>
        <span style={{ marginRight: "0.5rem" }}>🕶️</span>
        Deal With It!
      </>
    )}
  </button>
);

export default CreateGifButton;
