# Nova Furniture: actualización

## Rutas de entrega en móvil

- Pulsa **Iniciar ruta** para registrar el inicio y mostrar el recorrido desde el GPS actual hasta el cliente.
- El mapa muestra la ruta vial de OSRM, distancia y tiempo estimado. Si el domicilio no tiene coordenadas guardadas, se intenta localizar con OpenStreetMap Nominatim.
- Al confirmar una entrega, la app pregunta si quieres iniciar otra entrega o volver a la sucursal. Las siguientes entregas aparecen por ruta y número de parada.
- Configura la dirección de sucursal en Ajustes. Para una ubicación exacta, agrega `branch_lat` y `branch_lng`.
- Se necesita GPS permitido y conexión a internet. OSRM, Nominatim y las teselas de OpenStreetMap son servicios públicos que no requieren una clave; están sujetos a límites de uso y no ofrecen SLA. Para uso intensivo conviene configurar infraestructura propia.

## Modelos 3D

- El catálogo, los productos y el showroom generan muebles en el navegador sin costo por modelo. Los modelos se construyen con geometría procedural según el tipo, las dimensiones, el color y el material.
- Hay formas para sofá, seccional, butaca, silla, mesa de comedor, escritorio, cómoda, ropero, librero, cama y litera, entre otras. Los acabados y detalles también se generan localmente.
- En **IA > Foto a 3D**, el análisis local de imagen crea una aproximación sin llave ni servicio pagado. Una IA externa configurada puede estimar más atributos, pero no es necesaria para producir el modelo.
- La foto sirve como referencia para estimar tipo, color, proporciones y piezas; el resultado es una aproximación visual, no un archivo CAD exacto. Para mejorar el modelo, revisa el tipo 3D y las medidas del producto.

## Instalar el ZIP

Extrae las carpetas del ZIP sobre una copia del proyecto para reemplazar el código. Conserva el `.env` local y la base MongoDB. Después ejecuta `pip install -r requirements.txt` en backend, `npm install` en web/landing y `flutter pub get` en la app móvil.
