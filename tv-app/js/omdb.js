// OMDb (IMDb data): film details by IMDb id, and search.
var Omdb = (function () {
  var BASE = 'https://www.omdbapi.com/';

  function request(params) {
    var query = Object.keys(params).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
    }).join('&');
    var cacheKey = query;
    var hit = Store.cached(cacheKey);
    if (hit) return Promise.resolve(hit);

    var t0 = Date.now();
    Log.info('omdb fetch', query);
    return fetch(BASE + '?apikey=' + encodeURIComponent(CONFIG.OMDB_API_KEY) + '&' + query)
      .then(function (res) {
        Log.info('omdb', res.status, query, (Date.now() - t0) + 'ms');
        return res.json();
      })
      .then(function (data) {
        if (data.Response === 'False') {
          api.lastError = data.Error || 'OMDb error';
          Log.warn('omdb error', query, api.lastError);
          throw new Error(api.lastError);
        }
        Store.cache(cacheKey, data);
        return data;
      }, function (err) {
        Log.error('omdb failed', query, err);
        throw err;
      });
  }

  function clean(value) {
    return value && value !== 'N/A' ? value : '';
  }

  function toFilm(d) {
    return {
      id: d.imdbID,
      title: d.Title,
      year: clean(d.Year),
      rated: clean(d.Rated),
      genre: clean(d.Genre),
      plot: clean(d.Plot),
      poster: clean(d.Poster),
      runtimeMinutes: parseInt(clean(d.Runtime), 10) || 0,
      rating: clean(d.imdbRating),
      votes: clean(d.imdbVotes),
      metascore: clean(d.Metascore),
      language: clean(d.Language)
    };
  }

  var api = {
    lastError: null,
    film: function (id) {
      return request({ i: id, plot: 'full' }).then(toFilm);
    },
    films: function (ids) {
      // One failed lookup shouldn't empty the whole row.
      return Promise.all(ids.map(function (id) {
        return this.film(id).catch(function () { return null; });
      }, this)).then(function (list) { return list.filter(Boolean); });
    },
    search: function (text) {
      return request({ s: text, type: 'movie' }).then(function (data) {
        return data.Search.map(function (d) {
          return { id: d.imdbID, title: d.Title, year: clean(d.Year), poster: clean(d.Poster) };
        });
      }).catch(function (err) {
        if (/not found/i.test(err.message)) return [];
        throw err; // e.g. "Invalid API key!": show it instead of "no results"
      });
    }
  };
  return api;
})();
