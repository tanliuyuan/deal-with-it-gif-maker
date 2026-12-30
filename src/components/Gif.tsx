const Gif = ({ src }: { src?: string }) => {
  return (
    <div>
      <h3
        style={{
          marginBottom: "1.5rem",
          color: "#1a1a1a",
          fontSize: "1.6rem",
          fontWeight: "700",
          letterSpacing: "-0.01em",
        }}
      >
        🎉 Your "Deal With It" GIF is Ready!
      </h3>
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
