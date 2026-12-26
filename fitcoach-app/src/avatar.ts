import { Camera, CameraDirection, MediaTypeSelection } from '@capacitor/camera';

/** Lado de la foto de perfil guardada: basta para un círculo nítido y pesa unos pocos KB en el respaldo. */
const AVATAR_SIZE_PX = 256;
const JPEG_QUALITY = 0.8;
/** Lo que se pide a la cámara: algo más que el recorte final, para que quede nítido. */
const CAPTURE_SIZE_PX = 768;

/** Códigos del plugin cuando el usuario cancela la cámara o la galería: no es un error. */
const CANCEL_CODES = ['OS-PLUG-CAMR-0006', 'OS-PLUG-CAMR-0020'];

export type AvatarSource = 'camera' | 'gallery';

/** Foto de perfil tomada o elegida, recortada al centro en cuadrado; `undefined` si el usuario canceló. */
export async function pickAvatar(source: AvatarSource): Promise<string | undefined> {
  try {
    const webPath =
      source === 'camera'
        ? (await Camera.takePhoto({ cameraDirection: CameraDirection.Front, targetWidth: CAPTURE_SIZE_PX, targetHeight: CAPTURE_SIZE_PX })).webPath
        : (await Camera.chooseFromGallery({ mediaType: MediaTypeSelection.Photo, allowMultipleSelection: false })).results[0]?.webPath;
    return webPath ? await squareJpeg(webPath) : undefined;
  } catch (error) {
    if (CANCEL_CODES.includes((error as { code?: string } | null)?.code ?? '')) return undefined;
    throw error;
  }
}

/** Recorta la imagen al cuadrado central y la guarda como JPEG de `AVATAR_SIZE_PX`, en una URL de datos. */
async function squareJpeg(src: string): Promise<string> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE_PX;
  canvas.height = AVATAR_SIZE_PX;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se pudo preparar la foto.');
  context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, AVATAR_SIZE_PX, AVATAR_SIZE_PX);
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}
