import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

interface ImagePreviewModalProps {
  images: string[];
  selectedIndex: number | null;
  alt: string;
  onClose: () => void;
}

// Shows an image gallery with keyboard navigation and a close action.
const ImagePreviewModal = ({
  images,
  selectedIndex,
  alt,
  onClose,
}: ImagePreviewModalProps) => {
  const [activeIndex, setActiveIndex] = useState(selectedIndex ?? 0);
  const isOpen = selectedIndex !== null && images.length > 0;

  useEffect(() => {
    if (!isOpen) return;
    // Closes the preview or moves between images with the keyboard.
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      } else if (event.key === "ArrowLeft" && images.length > 1) {
        setActiveIndex((index) => (index - 1 + images.length) % images.length);
      } else if (event.key === "ArrowRight" && images.length > 1) {
        setActiveIndex((index) => (index + 1) % images.length);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [images.length, isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4"
      onClick={onClose}
    >
      <button
        type="button"
        aria-label="Close image preview"
        onClick={(event) => {
          event.stopPropagation();
          onClose();
        }}
        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/30"
      >
        <X className="h-5 w-5" />
      </button>
      {images.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous image"
            onClick={(event) => {
              event.stopPropagation();
              setActiveIndex((index) => (index - 1 + images.length) % images.length);
            }}
            className="absolute left-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/30"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>
          <button
            type="button"
            aria-label="Next image"
            onClick={(event) => {
              event.stopPropagation();
              setActiveIndex((index) => (index + 1) % images.length);
            }}
            className="absolute right-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/30"
          >
            <ChevronRight className="h-7 w-7" />
          </button>
          <span className="absolute bottom-4 rounded-full bg-black/55 px-3 py-1 text-sm font-semibold text-white">
            {activeIndex + 1} / {images.length}
          </span>
        </>
      )}
      <img
        src={images[activeIndex]}
        alt={images.length > 1 ? `${alt} ${activeIndex + 1} of ${images.length}` : alt}
        className="h-[85vh] w-[90vw] rounded-lg object-contain"
        onClick={(event) => event.stopPropagation()}
      />
    </div>,
    document.body
  );
};

export default ImagePreviewModal;
