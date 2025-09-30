import face_recognition
import numpy as np
import json
import sys
import argparse
from PIL import Image
import base64
import io

# Optimizar NumPy para mayor velocidad
np.seterr(all='ignore')  # Ignorar warnings para mayor velocidad

def descriptor_from_base64_image(base64_image):
    """
    Extrae descriptor facial de una imagen en base64 (optimizado para velocidad)
    
    Args:
        base64_image (str): Imagen codificada en base64
        
    Returns:
        list: Descriptor facial o None si no se detecta rostro
    """
    try:
        # Decodificar imagen base64
        image_data = base64.b64decode(base64_image.split(',')[1])
        image = Image.open(io.BytesIO(image_data))
        
        # Redimensionar imagen para acelerar procesamiento (máximo 600px de ancho)
        if image.width > 600:
            ratio = 600 / image.width
            new_height = int(image.height * ratio)
            image = image.resize((600, new_height), Image.Resampling.LANCZOS)
        
        # Convertir PIL a formato numpy para face_recognition
        image_array = np.array(image)
        
        # Usar modelo pequeño para mayor velocidad
        face_locations = face_recognition.face_locations(image_array, model="hog")  # hog es más rápido que cnn
        
        if len(face_locations) == 0:
            return None
        
        # Solo procesar la primera cara encontrada
        face_encodings = face_recognition.face_encodings(image_array, face_locations[:1])
        
        if len(face_encodings) == 0:
            return None
            
        return face_encodings[0].tolist()
        
    except Exception as e:
        print(f"Error procesando imagen: {str(e)}", file=sys.stderr)
        return None

def calculate_distance(descriptor1, descriptor2):
    """
    Calcula distancia euclidiana entre dos descriptores (optimizado)
    """
    # Usar operaciones vectorizadas de NumPy para mayor velocidad
    desc1 = np.asarray(descriptor1, dtype=np.float32)
    desc2 = np.asarray(descriptor2, dtype=np.float32)
    return float(np.linalg.norm(desc1 - desc2))

def main():
    parser = argparse.ArgumentParser(description='Identificador facial desde imagen base64')
    parser.add_argument('--image-file', help='Archivo con imagen en base64', required=True)
    parser.add_argument('--users-file', help='Archivo JSON con usuarios y descriptores', required=True)
    parser.add_argument('--threshold', type=float, default=0.6, help='Umbral de distancia')
    
    args = parser.parse_args()
    
    # Leer imagen desde archivo
    try:
        with open(args.image_file, 'r') as f:
            image_data = f.read().strip()
    except Exception as e:
        result = {
            "success": False,
            "error": f"Error leyendo archivo de imagen: {str(e)}",
            "found": False
        }
        print(json.dumps(result))
        return
    
    # Extraer descriptor de la imagen
    descriptor = descriptor_from_base64_image(image_data)
    
    if descriptor is None:
        result = {
            "success": False,
            "error": "No se pudo extraer descriptor de la imagen",
            "found": False
        }
        print(json.dumps(result))
        return
    
    # Cargar usuarios desde archivo
    try:
        with open(args.users_file, 'r') as f:
            users_data = json.load(f)
    except json.JSONDecodeError as e:
        result = {
            "success": False,
            "error": f"Error parseando datos de usuarios: {str(e)}",
            "found": False
        }
        print(json.dumps(result))
        return
    except FileNotFoundError as e:
        result = {
            "success": False,
            "error": f"Archivo de usuarios no encontrado: {str(e)}",
            "found": False
        }
        print(json.dumps(result))
        return
    
    # Buscar coincidencia
    min_distance = float('inf')
    matched_user = None
    
    for user in users_data:
        if 'descriptor' in user:
            distance = calculate_distance(descriptor, user['descriptor'])
            
            if distance < args.threshold and distance < min_distance:
                min_distance = distance
                matched_user = user
    
    if matched_user:
        result = {
            "success": True,
            "found": True,
            "user": {
                "nombre": matched_user.get("nombre"),
                "apellido": matched_user.get("apellido"),
                "documento": matched_user.get("documento")
            },
            "distance": min_distance,
            "descriptor": descriptor
        }
    else:
        result = {
            "success": True,
            "found": False,
            "descriptor": descriptor,
            "min_distance_found": min_distance if min_distance != float('inf') else None
        }
    
    print(json.dumps(result))

if __name__ == "__main__":
    main()