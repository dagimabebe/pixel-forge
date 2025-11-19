import { useState, useRef, useEffect, useCallback } from 'react';
import { toast, Toaster } from 'sonner';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Separator } from '@/components/ui/separator';
import { Icons } from '@/components/icons';
import { removeBackground } from '@imgly/background-removal';

const FILTERS = [
  { name: 'Grayscale', style: 'grayscale(1)' },
  { name: 'Sepia', style: 'sepia(1)' },
  { name: 'Invert', style: 'invert(1)' },
  { name: 'Vintage', style: 'sepia(0.6) contrast(1.1) brightness(0.9) saturate(1.2)' },
  { name: 'Noir', style: 'grayscale(1) contrast(1.2) brightness(0.8)' },
];

interface HistoryState {
  image: string;
  adjustments: { brightness: number; contrast: number; saturate: number };
  activeFilter: string | null;
  rotation: number;
  scale: { x: number; y: number };
  overlayImage: string | null;
  overlayPosition: { x: number; y: number };
}

const EditorPage = () => {
  const [image, setImage] = useState<string | null>('https://storage.googleapis.com/dala-prod-public-storage/generated-images/397af2af-03c5-479a-b502-cba777230706/placeholder-image-1ci9i5e-1763567497712.webp');
  const [adjustments, setAdjustments] = useState({ brightness: 100, contrast: 100, saturate: 100 });
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryState[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [rotation, setRotation] = useState(0);
  const [scale, setScale] = useState({ x: 1, y: 1 });
  const [overlayImage, setOverlayImage] = useState<string | null>(null);
  const [overlayPosition, setOverlayPosition] = useState({ x: 50, y: 50 });
  const [isRemovingBackground, setIsRemovingBackground] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement>(new Image());
  const overlayImageRef = useRef<HTMLImageElement | null>(new Image());

  const addStateToHistory = useCallback((newState: Partial<HistoryState>) => {
    const currentFullState = {
      image: image!,
      adjustments,
      activeFilter,
      rotation,
      scale,
      overlayImage,
      overlayPosition,
    };
    const nextState = { ...currentFullState, ...newState };
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(nextState);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  }, [history, historyIndex, image, adjustments, activeFilter, rotation, scale, overlayImage, overlayPosition]);


  const applyChanges = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const img = imageRef.current;
    if (!canvas || !ctx || !img.src) return;

    img.crossOrigin = 'Anonymous';

    const { naturalWidth, naturalHeight } = img;
    canvas.width = naturalWidth;
    canvas.height = naturalHeight;

    let filterString = '';
    if (activeFilter) {
      const filter = FILTERS.find(f => f.name === activeFilter);
      if (filter) filterString += filter.style + ' ';
    }
    filterString += `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%) saturate(${adjustments.saturate}%)`;

    ctx.filter = filterString;
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(scale.x, scale.y);
    ctx.drawImage(img, -naturalWidth / 2, -naturalHeight / 2);
    ctx.restore();

    if (overlayImage && overlayImageRef.current && overlayImageRef.current.complete) {
        const overlay = overlayImageRef.current;
        const x = (overlayPosition.x / 100) * canvas.width - overlay.width / 2;
        const y = (overlayPosition.y / 100) * canvas.height - overlay.height / 2;
        ctx.drawImage(overlay, x, y);
    }
  }, [adjustments, activeFilter, rotation, scale, overlayImage, overlayPosition]);

  useEffect(() => {
    imageRef.current.onload = applyChanges;
    if (image) {
      imageRef.current.src = image;
    }
  }, [image, applyChanges]);

  useEffect(() => {
    if (image) applyChanges();
  }, [adjustments, activeFilter, rotation, scale, overlayPosition, applyChanges]);

  useEffect(() => {
    if (overlayImage && overlayImageRef.current) {
      overlayImageRef.current.crossOrigin = 'Anonymous';
      overlayImageRef.current.onload = applyChanges;
      overlayImageRef.current.src = overlayImage;
    } else {
      applyChanges();
    }
  }, [overlayImage, applyChanges]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const newImageSrc = event.target?.result as string;
        setImage(newImageSrc);
        const initialState = { image: newImageSrc, adjustments: { brightness: 100, contrast: 100, saturate: 100 }, activeFilter: null, rotation: 0, scale: { x: 1, y: 1 }, overlayImage: null, overlayPosition: { x: 50, y: 50 } };
        setAdjustments(initialState.adjustments);
        setActiveFilter(initialState.activeFilter);
        setRotation(initialState.rotation);
        setScale(initialState.scale);
        setOverlayImage(null);
        setOverlayPosition({ x: 50, y: 50 });
        setHistory([initialState]);
        setHistoryIndex(0);
        toast.success('Image uploaded successfully!');
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAdjustmentChange = (type: 'brightness' | 'contrast' | 'saturate', value: number) => {
    const newAdjustments = { ...adjustments, [type]: value };
    setAdjustments(newAdjustments);
    addStateToHistory({ adjustments: newAdjustments });
  };

  const handleFilterClick = (filterName: string) => {
    const newFilter = activeFilter === filterName ? null : filterName;
    setActiveFilter(newFilter);
    addStateToHistory({ activeFilter: newFilter });
  };

  const handleRotate = (degree: number) => {
    const newRotation = rotation + degree;
    setRotation(newRotation);
    addStateToHistory({ rotation: newRotation });
  };

  const handleFlip = (axis: 'x' | 'y') => {
    const newScale = { ...scale, [axis]: scale[axis] * -1 };
    setScale(newScale);
    addStateToHistory({ scale: newScale });
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      const prevState = history[newIndex];
      setHistoryIndex(newIndex);
      setImage(prevState.image);
      setAdjustments(prevState.adjustments);
      setActiveFilter(prevState.activeFilter);
      setRotation(prevState.rotation);
      setScale(prevState.scale);
      setOverlayImage(prevState.overlayImage);
      setOverlayPosition(prevState.overlayPosition);
      toast.info('Undo successful');
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      const nextState = history[newIndex];
      setHistoryIndex(newIndex);
      setImage(nextState.image);
      setAdjustments(nextState.adjustments);
      setActiveFilter(nextState.activeFilter);
      setRotation(nextState.rotation);
      setScale(nextState.scale);
      setOverlayImage(nextState.overlayImage);
      setOverlayPosition(nextState.overlayPosition);
      toast.info('Redo successful');
    }
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const link = document.createElement('a');
      link.download = 'edited-image.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast.success('Image saved!');
    }
  };

  const handleOverlayUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
            const newOverlaySrc = event.target?.result as string;
            setOverlayImage(newOverlaySrc);
            addStateToHistory({ overlayImage: newOverlaySrc });
            toast.success('Overlay image added!');
        };
        reader.readAsDataURL(file);
    }
  };

  const handleOverlayPositionChange = (axis: 'x' | 'y', value: number) => {
    const newPosition = { ...overlayPosition, [axis]: value };
    setOverlayPosition(newPosition);
    addStateToHistory({ overlayPosition: newPosition });
  };

  const handleRemoveBackground = async () => {
    if (!image) {
        toast.error('Please upload an image first.');
        return;
    }

    setIsRemovingBackground(true);
    const promise = removeBackground(image).then((blob) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            const newImageSrc = reader.result as string;
            addStateToHistory({ image: newImageSrc });
            setImage(newImageSrc);
        };
        reader.readAsDataURL(blob);
        return 'Background removed successfully!';
    }).catch((error) => {
        console.error(error);
        return 'Failed to remove background.';
    }).finally(() => {
        setIsRemovingBackground(false);
    });

    toast.promise(promise, {
        loading: 'Removing background...',
        success: (message) => message,
        error: (message) => message,
    });
  };

  return (
    <div className='flex flex-col lg:flex-row h-screen font-sans bg-gradient-to-br from-black via-gray-900 to-yellow-900 text-white'>
      <Toaster position='top-center' richColors />
      <aside className='w-full lg:w-80 bg-card border-r border-border p-6 space-y-6 overflow-y-auto'>
        <div className='space-y-4'>
            <h2 className='text-xl font-semibold'>Rembo Editor</h2>
            <div className='flex items-center space-x-2'>
                <input type='file' id='image-upload' accept='image/*' onChange={handleImageUpload} className='hidden' />
                <label htmlFor='image-upload' className='flex-grow'>
                    <Button asChild className='w-full cursor-pointer'>
                        <span><Icons.upload className='w-4 h-4 mr-2' /> Upload Image</span>
                    </Button>
                </label>
                <Button onClick={handleSave} size='icon' variant='outline'><Icons.save className='w-4 h-4' /></Button>
            </div>
        </div>

        <Separator />
        <div className='space-y-4'>
            <h3 className='text-lg font-medium'>Tools</h3>
            <input type='file' id='overlay-upload' accept='image/*' onChange={handleOverlayUpload} className='hidden' />
            <label htmlFor='overlay-upload' className='w-full'>
                <Button asChild className='w-full cursor-pointer' variant='outline'>
                    <span><Icons.layers className='w-4 h-4 mr-2' /> Add Overlay</span>
                </Button>
            </label>
            <Button onClick={handleRemoveBackground} variant='outline' className='w-full' disabled={isRemovingBackground}>
                <Icons.wand className='w-4 h-4 mr-2' /> {isRemovingBackground ? 'Processing...' : 'Remove Background'}
            </Button>
        </div>

        {overlayImage && (
            <div className='space-y-4'>
                <h3 className='text-lg font-medium'>Overlay</h3>
                <div className='space-y-2'>
                    <label htmlFor='overlayX' className='text-sm'>Overlay X</label>
                    <Slider id='overlayX' min={0} max={100} value={[overlayPosition.x]} onValueChange={([val]) => handleOverlayPositionChange('x', val)} />
                </div>
                <div className='space-y-2'>
                    <label htmlFor='overlayY' className='text-sm'>Overlay Y</label>
                    <Slider id='overlayY' min={0} max={100} value={[overlayPosition.y]} onValueChange={([val]) => handleOverlayPositionChange('y', val)} />
                </div>
            </div>
        )}

        <Separator />

        <div className='space-y-4'>
            <h3 className='text-lg font-medium'>History</h3>
            <div className='flex items-center space-x-2'>
                <Button onClick={handleUndo} disabled={historyIndex <= 0} variant='outline' size='icon' aria-label='Undo'>
                    <Icons.undo className='h-4 w-4' />
                </Button>
                <Button onClick={handleRedo} disabled={historyIndex >= history.length - 1} variant='outline' size='icon' aria-label='Redo'>
                    <Icons.redo className='h-4 w-4' />
                </Button>
            </div>
        </div>

        <Separator />

        <div className='space-y-4'>
          <h3 className='text-lg font-medium'>Transform</h3>
          <div className='flex items-center space-x-2'>
              <Button onClick={() => handleRotate(-90)} variant='outline' className='flex-1'><Icons.rotateLeft className='w-4 h-4 mr-2' /> Rotate Left</Button>
              <Button onClick={() => handleRotate(90)} variant='outline' className='flex-1'>Rotate Right <Icons.rotateRight className='w-4 h-4 ml-2' /></Button>
          </div>
          <div className='flex items-center space-x-2'>
              <Button onClick={() => handleFlip('y')} variant='outline' className='flex-1'><Icons.flipVertical className='w-4 h-4 mr-2' /> Flip Vertical</Button>
              <Button onClick={() => handleFlip('x')} variant='outline' className='flex-1'>Flip Horizontal<Icons.flipHorizontal className='w-4 h-4 ml-2' /></Button>
          </div>
        </div>

        <Separator />

        <div className='space-y-4'>
          <h3 className='text-lg font-medium'>Adjustments</h3>
          <div className='space-y-2'>
            <label htmlFor='brightness' className='text-sm'>Brightness</label>
            <Slider id='brightness' min={0} max={200} value={[adjustments.brightness]} onValueChange={([val]) => handleAdjustmentChange('brightness', val)} />
          </div>
          <div className='space-y-2'>
            <label htmlFor='contrast' className='text-sm'>Contrast</label>
            <Slider id='contrast' min={0} max={200} value={[adjustments.contrast]} onValueChange={([val]) => handleAdjustmentChange('contrast', val)} />
          </div>
          <div className='space-y-2'>
            <label htmlFor='saturate' className='text-sm'>Saturation</label>
            <Slider id='saturate' min={0} max={200} value={[adjustments.saturate]} onValueChange={([val]) => handleAdjustmentChange('saturate', val)} />
          </div>
        </div>

        <Separator />

        <div className='space-y-4'>
          <h3 className='text-lg font-medium'>Filters</h3>
          <div className='grid grid-cols-2 gap-2'>
            {FILTERS.map((filter) => (
              <Button key={filter.name} onClick={() => handleFilterClick(filter.name)} variant={activeFilter === filter.name ? 'secondary' : 'outline'}>
                {filter.name}
              </Button>
            ))}
          </div>
        </div>
      </aside>
      <main className='flex-1 flex items-center justify-center p-6 bg-muted/40'>
        <canvas ref={canvasRef} className='max-w-full max-h-full object-contain shadow-lg rounded-lg'></canvas>
      </main>
    </div>
  );
};

export default EditorPage;
