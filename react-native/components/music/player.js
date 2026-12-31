import {NativeEventEmitter, NativeModules} from 'react-native';

import {api} from '../api';
import {mixChristmas} from '../seasonal/christmasMusic';
import secrets from '../secerts.json';
import {withSpeakers} from './speakers';

const BASE_URL = "https://aio.ltvb.nl/get-mp3/";

// This device's own player; `player` below sends music to the speakers instead while you're home (speakers.js).
const local = {
  GO_BACK_TO_START_OF_SONG_AFTER_SECONDS: 5,
  playInterval: null,

  async play(song, set, get) {
    await NativeModules.AudioPlayer.play(BASE_URL + song.id, {
      title: song.title,
      artist: song.artist,
      album: song.album,
      artwork: song.image_url,
    }, { Authorization: `Bearer ${secrets.API_KEY}` });

    set('music.now-playing', song);

    // Get the next song and prepare the song
    const queue = get('music.queue') || [];
    if (queue.length > 0) {
      api.get(`/get-mp3/${queue[0].id}/prepare`);
    }

    await local.createPlay(song.id);

    clearInterval(local.playInterval);
    local.playInterval = setInterval(() => local.createPlay(song.id), 5000);
  },

  async playPlaylist(songs, set, atIndex = null, get) {
    let songsToShuffle = [...songs];
    const pickedSong = atIndex != null;
    if (!pickedSong) {
      songsToShuffle.sort(() => Math.random() - 0.5);
      // In season, Christmas songs creep into the shuffle (seasonal/christmasMusic.js);
      // on a plain shuffle that includes the very first song.
      songsToShuffle = await mixChristmas(songsToShuffle);
      atIndex = 0;
    }

    const songToPlay = songsToShuffle[atIndex];

    set('music.last-songs', songs.slice(0, pickedSong ? atIndex : 0));

    songsToShuffle = songsToShuffle.slice(atIndex + 1);

    if (pickedSong) {
      songsToShuffle.sort(() => Math.random() - 0.5);
      // The song you picked plays first; the shuffle after it gets the mix.
      songsToShuffle = await mixChristmas(songsToShuffle, {exclude: [songToPlay.id]});
    }

    set('music.queue', songsToShuffle);

    await player.play(songToPlay, set, get);
  },

  async next(set, get) {
    const queue = get('music.queue') || [];
    if (queue.length === 0) return;

    const currentlyPlaying = get('music.now-playing');
    const lastSongs = get('music.last-songs') || [];
    if (currentlyPlaying) {
      set('music.last-songs', [...lastSongs, currentlyPlaying]);
    }

    set('music.queue', queue.slice(1));
    await local.play(queue[0], set, get);
  },

  async previous(set, get) {
    // Like most players: past the first few seconds, "previous" restarts the
    // current song; before that, it jumps to the actual previous song.
    const position = await local.currentTime();
    if (get('music.now-playing') && position > local.GO_BACK_TO_START_OF_SONG_AFTER_SECONDS) {
      NativeModules.AudioPlayer.seek(0);
      return;
    }

    const queue = get('music.queue') || [];
    const lastSongs = get('music.last-songs') || [];
    if (lastSongs.length === 0) {
      NativeModules.AudioPlayer.seek(0);
      return;
    }

    const currentlyPlaying = get('music.now-playing');
    const previousSong = lastSongs[lastSongs.length - 1];
    set('music.last-songs', lastSongs.slice(0, -1));
    set('music.queue', currentlyPlaying ? [currentlyPlaying, ...queue] : [...queue]);
    await local.play(previousSong, set, get);
  },

  // "Hey Siri, play <query>"
  async playFromQuery(query, set, get) {
    const results = await api.get('/music/search?use_liked_songs=true&term=' + encodeURIComponent(query));
    if (!results || results.length === 0) {
      return;
    }
    await player.play(results[0], set, get);
  },

  toggleRepeat(set, get) {
    local.setRepeat(!get('music.repeat'), set);
  },

  setRepeat(enabled, set) {
    set('music.repeat', enabled);
    NativeModules.AudioPlayer.setRepeat(enabled);
  },

  // Restart the current song from the beginning; used when repeat is on and
  // the song has played to the end.
  async repeatCurrent() {
    NativeModules.AudioPlayer.seek(0);
    await NativeModules.AudioPlayer.resume();
  },

  async pause() {
    await NativeModules.AudioPlayer.pause();
  },

  async resume() {
    await NativeModules.AudioPlayer.resume();
  },

  async currentTime() {
    return await NativeModules.AudioPlayer.currentTime();
  },

  seek(seconds) {
    NativeModules.AudioPlayer.seek(seconds);
  },

  subscribe(set, get) {
    const emitter = new NativeEventEmitter(NativeModules.AudioPlayer);
    const stateSub = emitter.addListener('playbackStateChanged', ({isPlaying, ended}) => {
      // Stopped here because the music moved to the speakers; what they play is shown instead.
      if (get('music.output') === 'speakers') return;
      set('music.now-playing.is-playing', isPlaying);

      if (ended) {
        if (get('music.repeat')) return local.repeatCurrent();
        return player.next(set, get);
      }
    });
    const commandSub = emitter.addListener('remoteCommand', ({command, enabled}) => {
      if (command === 'next') return player.next(set, get);
      if (command === 'previous') return player.previous(set, get);
      if (command === 'repeat') return set('music.repeat', enabled);
    });

    // macOS doesnt have SiriIntents.
    let siriSub = null;
    if (NativeModules.SiriIntents) {
      const siriEmitter = new NativeEventEmitter(NativeModules.SiriIntents);
      siriSub = siriEmitter.addListener('siriPlay', ({query}) => player.playFromQuery(query, set, get));
    }
    return () => {
      stateSub.remove();
      commandSub.remove();
      siriSub?.remove();
    };
  },

  async createPlay(songId){
    console.log('Creating play for', songId);

    try {
      const seconds_played = await NativeModules.AudioPlayer.currentTime();
      const response = await api.post('/music/stats/create', { song_id: songId, seconds_played });
      console.log('Play created successfully:', response);
    } catch (error) {
      console.error('Error creating play:', error);
    }
  }
};

export const player = withSpeakers(local);
