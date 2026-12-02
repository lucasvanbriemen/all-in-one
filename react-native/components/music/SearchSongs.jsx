import {Pressable, StyleSheet, Text, TextInput, ScrollView} from 'react-native';
import React, {useEffect, useState} from 'react';

import {Song} from './Song';
import {api} from '../api';
import {player} from './player';
import {useAppContext} from '../../context/AppContext';
import {useCompactLayout} from '../useCompactLayout';
import { useColor } from "../theme"

export function SearchSongs() {
  const styles = createStyles();

  const isCompact = useCompactLayout();

  const {get, set} = useAppContext();

  const [searchResults, setSearchResults] = useState([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => searchSongs(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  function searchSongs(term) {
    api.get('/music/search?term=' + term).then(response => {
      setSearchResults(response);
    });
  }

  return (
    <ScrollView style={styles.content}>
      <TextInput
        style={[styles.searchInput, isCompact && styles.searchInputCompact]}
        placeholder="Search songs..."
        onChangeText={text => setSearch(text)}
      />

      {searchResults.map((song, index) => (
        <Song key={song.id} song={song} isEven={index % 2 === 0} onClick={() => player.play(song, set, get)} />
      ))}
    </ScrollView>
  );
}

const createStyles = () => StyleSheet.create({
  statsContainer: {
    flexDirection: 'row',
    gap: 16,
    paddingTop: 16,
  },
  searchInput: {
    borderColor: useColor("outline"),
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
    marginVertical: 16,
    color: useColor("on-surface"),
    width: '50%',
    alignSelf: 'center',
  },
  searchInputCompact: {
    width: '100%',
  },
});
