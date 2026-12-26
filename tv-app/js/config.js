// App settings. Edit these, then repackage and reinstall the app.
var CONFIG = {
  // Free key from https://www.omdbapi.com/apikey.aspx (1,000 requests a day).
  OMDB_API_KEY: '42e3112c',

  // The player page loaded full screen in an iframe. {imdbId} is replaced
  // with the film's IMDb id and {start} with the resume position in seconds.
  // This is the server's proxy for the embed, which presses play by itself;
  // the embed's own address is EMBED_URL in app/controllers/tv_player_controller.rb.
  PLAYER_URL: 'https://aio.ltvb.nl/tv/player/{imdbId}?start={start}',

  // The films in your library, newest first (IMDb ids).
  // Later this can come from the video server instead.
  LIBRARY: [
    'tt15239678', // Dune: Part Two
    'tt1160419',  // Dune
    'tt0816692',  // Interstellar
    'tt1375666',  // Inception
    'tt0111161',  // The Shawshank Redemption
    'tt0468569',  // The Dark Knight
    'tt0133093',  // The Matrix
    'tt6751668',  // Parasite
    'tt0245429',  // Spirited Away
    'tt2582802'   // Whiplash
  ],

  // How long OMDb answers are kept on the TV before asking again.
  CACHE_DAYS: 7,

  // Show the debug log panel on start. The red (A) button toggles it anyway.
  DEBUG: false
};
