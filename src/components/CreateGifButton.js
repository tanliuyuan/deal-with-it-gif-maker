import React from "react";

const CreateGifButton = ({ onClick, disabled, isLoading }) => (
  <button 
    className="create-gif-button" 
    onClick={onClick} 
    type="button"
    disabled={disabled}
  >
    {isLoading ? (
      <>
        <span style={{ marginRight: '0.5rem' }}>⏳</span>
        Creating GIF...
      </>
    ) : (
      <>
        <span style={{ marginRight: '0.5rem' }}>🕶️</span>
        Deal With It!
      </>
    )}
  </button>
);

export default CreateGifButton;
