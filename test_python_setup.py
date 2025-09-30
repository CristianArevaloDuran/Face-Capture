import face_recognition
import numpy as np
import sys

def test_face_recognition():
    """
    Test básico para verificar que face_recognition está funcionando
    """
    print("Probando face_recognition library...")
    
    try:
        # Crear una imagen de prueba simple (negra)
        test_image = np.zeros((100, 100, 3), dtype=np.uint8)
        
        # Intentar obtener encodings (debería retornar lista vacía ya que no hay rostros)
        encodings = face_recognition.face_encodings(test_image)
        
        print(f"✅ face_recognition está funcionando correctamente")
        print(f"   - Encodings encontrados en imagen de prueba: {len(encodings)}")
        print(f"   - Versión de numpy: {np.__version__}")
        
        return True
        
    except Exception as e:
        print(f"❌ Error en face_recognition: {str(e)}")
        return False

if __name__ == "__main__":
    print("=== Test de Configuración Python ===")
    print(f"Python version: {sys.version}")
    print()
    
    # Test face_recognition
    if test_face_recognition():
        print("\n🎉 ¡Configuración Python exitosa!")
        print("El sistema está listo para procesar imágenes faciales.")
    else:
        print("\n💥 Error en la configuración")
        print("Revisa la instalación de las dependencias:")
        print("pip install -r requirements.txt")
        sys.exit(1)