# Americano de Navidad

Página sencilla para el americano de pádel: bienvenida, votos de quién gana cada partido, resultados y ranking de predicciones.

Son 4 bloques y 3 partidos por bloque, porque juegan 12 y cada partido es de a 4.

## Guardar los votos en un Google Sheet

Así cada jugadora puede votar desde su celular y todo queda en la misma hoja.

1. Crea un Google Sheet nuevo, por ejemplo `Americano Navidad`.
2. Abre **Extensiones → Apps Script**.
3. Borra lo que haya y pega el contenido de `google-apps-script/Code.gs`.
4. Guarda y ejecuta la función `inicializar` una vez. Acepta los permisos.
5. Arriba a la derecha: **Implementar → Nueva implementación**.
6. Tipo: **Aplicación web**.
7. Ejecutar como: **Yo**.
8. Quién tiene acceso: **Cualquier persona**.
9. Copia la URL que termina en `/exec`.
10. Pégala en `config.js`, en `sheetApiUrl`.

La clave de organización vive en la hoja `Config`, celda `B1`, y también en `config.js`. Las dos tienen que decir lo mismo. Parte en `navidad`.

En el Sheet vas a ver 4 pestañas:

- `Partidos`: parejas, votación y ganadora
- `Votos`: el nombre de cada una y lo que votó
- `Ranking`: quién lleva más aciertos
- `Config`: la clave

## Cómo usarla en la cancha

1. En **Partidos**, cada una ve el cuadro completo, separado por horario: 12:00, 12:30, 13:00 y 13:30.
2. Cada jugadora entra a **Votar**, elige su nombre de la lista y marca todos los partidos. Si falta alguno, la página avisa el bloque.
3. Cuando termine un partido, entren a **Resultados**, usen la clave y marquen la pareja ganadora.
4. En **Ranking**, y también en la pestaña `Ranking` del Sheet, se ve quién acertó más.

## Publicar en GitHub Pages

Este repositorio es de una cuenta personal. En el plan gratis, GitHub Pages solo funciona si el repositorio es público.

1. En GitHub, abran **Settings → General** y cambien la visibilidad a **Public**.
2. En **Settings → Pages**, elijan **Deploy from a branch**.
3. Usen la rama `main` y la carpeta `/ (root)`.
4. La página queda en `https://padelytics-dev.github.io/americanos/`.

Si después de un cambio la página se ve igual que antes, recarguen con Cmd+Shift+R o cierren la pestaña y vuelvan a abrirla. El navegador puede guardar los archivos anteriores unos minutos.
