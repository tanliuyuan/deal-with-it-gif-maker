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
      <p className="upload-hint">or drag and drop an image here</p>
      <p className="upload-formats">Supports JPG, PNG, GIF</p>
    </div>
  );
};

export default ImageUpload;
