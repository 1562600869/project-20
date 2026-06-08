import { useState, useEffect, useCallback } from 'react'
import './ImageGallery.css'

interface PicsumImage {
  id: string
  author: string
  width: number
  height: number
  url: string
  download_url: string
}

function ImageGallery() {
  const [images, setImages] = useState<PicsumImage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [previewIndex, setPreviewIndex] = useState<number | null>(null)
  const [failedIds, setFailedIds] = useState<Set<string>>(new Set())

  const fetchImages = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const page = Math.floor(Math.random() * 50) + 1
      const res = await fetch(`https://picsum.photos/v2/list?page=${page}&limit=20`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data: PicsumImage[] = await res.json()
      setImages(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to fetch images')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchImages()
  }, [fetchImages])

  const openPreview = (index: number) => setPreviewIndex(index)
  const closePreview = () => setPreviewIndex(null)

  const goPrev = useCallback(() => {
    setPreviewIndex(prev => (prev !== null && prev > 0 ? prev - 1 : prev))
  }, [])

  const goNext = useCallback(() => {
    setPreviewIndex(prev =>
      prev !== null && prev < images.length - 1 ? prev + 1 : prev
    )
  }, [images.length])

  useEffect(() => {
    if (previewIndex === null) return

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePreview()
      else if (e.key === 'ArrowLeft') goPrev()
      else if (e.key === 'ArrowRight') goNext()
    }

    document.addEventListener('keydown', handleKey)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKey)
      document.body.style.overflow = ''
    }
  }, [previewIndex, goPrev, goNext])

  const handleImageError = (id: string) => {
    setFailedIds(prev => new Set(prev).add(id))
  }

  const getThumbnailUrl = (id: string) => `https://picsum.photos/id/${id}/400/300`
  const getFullUrl = (id: string) => `https://picsum.photos/id/${id}/1200/800`

  if (loading) {
    return (
      <div className="gallery-status">
        <div className="spinner" />
        <p>Loading images...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="gallery-status">
        <p className="error-text">Failed to load images: {error}</p>
        <button className="retry-btn" onClick={fetchImages}>Retry</button>
      </div>
    )
  }

  if (images.length === 0) {
    return (
      <div className="gallery-status">
        <p>No images found.</p>
        <button className="retry-btn" onClick={fetchImages}>Reload</button>
      </div>
    )
  }

  return (
    <div className="gallery-container">
      <h1 className="gallery-title">Image Gallery</h1>

      <div className="gallery-grid">
        {images.map((img, index) => (
          <div
            key={img.id}
            className="gallery-item"
            onClick={() => !failedIds.has(img.id) && openPreview(index)}
          >
            {failedIds.has(img.id) ? (
              <div className="image-error">
                <span>Failed to load</span>
              </div>
            ) : (
              <>
                <img
                  src={getThumbnailUrl(img.id)}
                  alt={`Photo by ${img.author}`}
                  loading="lazy"
                  onError={() => handleImageError(img.id)}
                />
                <div className="image-overlay">
                  <span className="image-author">{img.author}</span>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {previewIndex !== null && (
        <div className="lightbox" onClick={closePreview}>
          <button
            className="lightbox-close"
            onClick={closePreview}
            aria-label="Close"
          >
            &times;
          </button>

          <button
            className="lightbox-nav lightbox-prev"
            onClick={e => { e.stopPropagation(); goPrev() }}
            disabled={previewIndex === 0}
            aria-label="Previous"
          >
            &#8249;
          </button>

          <div className="lightbox-content" onClick={e => e.stopPropagation()}>
            <img
              src={getFullUrl(images[previewIndex].id)}
              alt={`Photo by ${images[previewIndex].author}`}
            />
            <p className="lightbox-caption">
              {images[previewIndex].author}
              <span className="lightbox-counter">
                {previewIndex + 1} / {images.length}
              </span>
            </p>
          </div>

          <button
            className="lightbox-nav lightbox-next"
            onClick={e => { e.stopPropagation(); goNext() }}
            disabled={previewIndex === images.length - 1}
            aria-label="Next"
          >
            &#8250;
          </button>
        </div>
      )}
    </div>
  )
}

export default ImageGallery
