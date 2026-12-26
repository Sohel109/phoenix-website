import { fitWithin } from '../data/news';

/** Lit une image choisie et la réduit à `maxSide` px (1600 par défaut) sur son plus grand côté, sans recadrage (JPEG). */
export async function fileToJpeg(file: File, maxSide?: number): Promise<string> {
    const url = URL.createObjectURL(file);
    try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('Image illisible'));
            image.src = url;
        });
        const { outW, outH } = fitWithin(img.naturalWidth, img.naturalHeight, maxSide);
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Image illisible');
        context.drawImage(img, 0, 0, outW, outH);
        return canvas.toDataURL('image/jpeg', 0.85);
    } finally {
        URL.revokeObjectURL(url);
    }
}
