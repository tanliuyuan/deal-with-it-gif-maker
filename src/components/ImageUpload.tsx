import { useState, type ChangeEvent, type DragEvent } from "react";

type Props = {
  onUpload: (file: File | undefined) => void;
};

const ImageUpload = ({ onUpload }: Props) => {
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      onUpload(files[0]);
    }
  };

  return (
    <div
      className={`upload-card ${isDragOver ? "drag-over" : ""}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="file-input-wrapper">
        <input
          className="file-input"
          type="file"
          onChange={(e: ChangeEvent<HTMLInputElement>) => onUpload(e.target.files?.[0])}
          accept="image/*"
          id="file-upload"
        />
        <label htmlFor="file-upload" className="file-input-button">
          <span className="upload-icon">📸</span>
          Choose Your Photo
        </label>
      </div>
      <p
        style={{
          marginTop: "1.5rem",
          color: "#4a5568",
          fontSize: "1rem",
          fontWeight: "500",
        }}
      >
        or drag and drop an image here
      </p>
      <p
        style={{
          marginTop: "0.5rem",
          color: "#718096",
          fontSize: "0.9rem",
          fontWeight: "400",
        }}
      >
        Supports JPG, PNG, GIF
      </p>
    </div>
  );
};

export default ImageUpload;
