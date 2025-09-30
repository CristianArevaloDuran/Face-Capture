import face_recognition
import numpy as np
import json
import sys
import os
from PIL import Image
import argparse

def extract_face_descriptor(image_path):
    """
    Extrae el descriptor facial de una imagen usando face_recognition
    
    Args:
        image_path (str): Ruta a la imagen
        
    Returns:
        list: Descriptor facial como lista de 128 valores float, o None si no se detecta rostro
    """
    try:
        # Cargar la imagen
        image = face_recognition.load_image_file(image_path)
        
        # Obtener encodings (descriptores) de rostros en la imagen
        face_encodings = face_recognition.face_encodings(image)
        
        if len(face_encodings) == 0:
            return None
            
        # Tomar el primer rostro detectado
        face_encoding = face_encodings[0]
        
        # Convertir numpy array a lista para JSON
        return face_encoding.tolist()
        
    except Exception as e:
        print(f"Error procesando {image_path}: {str(e)}", file=sys.stderr)
        return None

def process_images_in_directory(directory_path):
    """
    Procesa todas las imágenes JPG en un directorio y extrae descriptores
    
    Args:
        directory_path (str): Ruta al directorio con imágenes
        
    Returns:
        list: Lista de descriptores válidos
    """
    descriptors = []
    
    if not os.path.exists(directory_path):
        print(f"Error: El directorio {directory_path} no existe", file=sys.stderr)
        return descriptors
    
    # Obtener todas las imágenes JPG en el directorio
    image_files = [f for f in os.listdir(directory_path) if f.lower().endswith(('.jpg', '.jpeg', '.png'))]
    
    if not image_files:
        print(f"No se encontraron imágenes en {directory_path}", file=sys.stderr)
        return descriptors
    
    for image_file in image_files:
        image_path = os.path.join(directory_path, image_file)
        descriptor = extract_face_descriptor(image_path)
        
        if descriptor is not None:
            descriptors.append(descriptor)
            print(f"✓ Descriptor extraído de {image_file}", file=sys.stderr)
        else:
            print(f"✗ No se pudo extraer descriptor de {image_file}", file=sys.stderr)
    
    return descriptors

def calculate_average_descriptor(descriptors):
    """
    Calcula el descriptor promedio de una lista de descriptores
    
    Args:
        descriptors (list): Lista de descriptores (listas de 128 valores)
        
    Returns:
        list: Descriptor promedio
    """
    if not descriptors:
        return None
    
    # Convertir a numpy array para facilitar cálculos
    descriptors_array = np.array(descriptors)
    
    # Calcular promedio
    avg_descriptor = np.mean(descriptors_array, axis=0)
    
    return avg_descriptor.tolist()

def main():
    parser = argparse.ArgumentParser(description='Extractor de descriptores faciales')
    parser.add_argument('directory', help='Directorio con imágenes a procesar')
    parser.add_argument('--output', help='Archivo de salida JSON (opcional)')
    
    args = parser.parse_args()
    
    # Procesar imágenes
    descriptors = process_images_in_directory(args.directory)
    
    if not descriptors:
        result = {
            "success": False,
            "error": "No se pudieron extraer descriptores de ninguna imagen",
            "descriptors_count": 0,
            "average_descriptor": None
        }
    else:
        # Calcular descriptor promedio
        avg_descriptor = calculate_average_descriptor(descriptors)
        
        result = {
            "success": True,
            "descriptors_count": len(descriptors),
            "average_descriptor": avg_descriptor,
            "all_descriptors": descriptors
        }
    
    # Imprimir resultado como JSON
    print(json.dumps(result, indent=2))
    
    # Si se especifica archivo de salida, guardar ahí también
    if args.output:
        with open(args.output, 'w') as f:
            json.dump(result, f, indent=2)

if __name__ == "__main__":
    main()