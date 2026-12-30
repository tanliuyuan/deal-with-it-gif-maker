const Gif = ({ src }: { src?: string }) => {
  return (
    <div>
      <h3 className="gif-title">🎉 Your "Deal With It" GIF is Ready!</h3>
      <div className="gif-result">
        {/* Shown at its real size (an emoji stays small), but never wider than the card or screen. */}
        <img
          alt="deal-with-it"
          src={src}
          style={{
            display: "block",
            maxWidth: "min(480px, 100%)",
            maxHeight: "60vh",
            width: "auto",
            height: "auto",
          }}
        />
      </div>
    </div>
  );
};

export default Gif;
