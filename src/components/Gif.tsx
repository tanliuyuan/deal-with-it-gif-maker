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
        <img
          alt="deal-with-it"
          className="img-fluid"
          src={src}
          style={{ width: "100%", height: "auto", display: "block" }}
        />
      </div>
    </div>
  );
};

export default Gif;
