import { ApiError } from './api';

export async function preparePhoto(file:File):Promise<string>{
  if(file.size>6*1024*1024)throw new ApiError('photo_too_large',413);
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new ApiError('invalid_photo',400);
  let image:ImageBitmap;
  try{image=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{throw new ApiError('invalid_photo',400);}
  try{
    if(!image.width||!image.height||image.width*image.height>24_000_000)throw new ApiError('photo_dimensions',400);
    const scale=Math.min(1,1600/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.floor(image.width*scale));canvas.height=Math.max(1,Math.floor(image.height*scale));
    const context=canvas.getContext('2d');if(!context)throw new ApiError('invalid_photo',400);
    context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
    // Decoding into a fresh canvas removes GPS/EXIF and normalises orientation.
    for(const quality of [.85,.7,.55]){
      const data=canvas.toDataURL('image/jpeg',quality);
      if(data.length<=Math.floor(1024*1024*4/3))return data;
    }
    throw new ApiError('photo_too_large',413);
  }finally{image.close();}
}
