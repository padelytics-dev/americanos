window.AMERICANO_CONFIG = {
  eventName: "Americano de Navidad",
  adminPin: "navidad",
  // Pega aquí la URL de la aplicación web de Apps Script, la que termina en /exec
  sheetApiUrl: "https://script.google.com/macros/s/AKfycbxbsQYMydX657D7zekkSwHZjdCzBUYjF4yKrD8VWzBwJw5_nl41PHe_nD62CIZbGHjV-g/exec",
  welcomeTitle: "Hola, bienvenidas al Americano de Navidad",
  welcomeLines: [
    "Ojalá la hayan pasado muy bien con su familia.",
    "Hoy vamos a disfrutar un montón en la cancha.",
    "Antes de cada partido, voten por quién creen que va a ganar.",
    "La que más aciertos tenga, se lleva el premio de las predicciones.",
  ],
  blocks: 4,
  matchesPerBlock: 3,
  schedule: [
    {
      time: "12:00",
      matches: [
        { court: 1, teamA: "Vale / Javi", teamB: "Cata / Nata" },
        { court: 2, teamA: "Dani N / Fichi", teamB: "Fi / Pasqui" },
        { court: 3, teamA: "Brenda / Maca", teamB: "Eli / Chofa" },
      ],
    },
    {
      time: "12:30",
      matches: [
        { court: 1, teamA: "Vale / Fichi", teamB: "Brenda / Pasqui" },
        { court: 2, teamA: "Dani N / Maca", teamB: "Cata / Chofa" },
        { court: 3, teamA: "Fi / Javi", teamB: "Eli / Nata" },
      ],
    },
    {
      time: "13:00",
      matches: [
        { court: 1, teamA: "Vale / Nata", teamB: "Dani N / Pasqui" },
        { court: 2, teamA: "Cata / Maca", teamB: "Fi / Fichi" },
        { court: 3, teamA: "Brenda / Chofa", teamB: "Eli / Javi" },
      ],
    },
    {
      time: "13:30",
      matches: [
        { court: 1, teamA: "Vale / Maca", teamB: "Brenda / Javi" },
        { court: 2, teamA: "Dani N / Chofa", teamB: "Fi / Nata" },
        { court: 3, teamA: "Cata / Fichi", teamB: "Eli / Pasqui" },
      ],
    },
  ],
};
