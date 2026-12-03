import {Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {useEffect, useState} from 'react';

import {fileSystem} from '../fileSystem';
import {useRef} from 'react';
import {useColor} from '../theme';

// `mode` is 'files' or 'code' when a shortcut opened the sidebar, and null
// when it was opened from the sidebar itself or closed with Escape.
export function SearchSidebar({onOpenFile, projectRoot, mode, onModeChange}) {
  const styles = createStyles();

  const inputRef = useRef(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchingTerm, setSearchingTerm] = useState(mode ?? 'files');
  const [searchResults, setSearchResults] = useState([]);

  // A shortcut both picks the tab and puts the cursor in the input, so typing
  // can start straight away like VS Code's quick open.
  useEffect(() => {
    if (!mode) {
      return;
    }

    setSearchingTerm(mode);
    inputRef.current?.focus?.();
  }, [mode]);

  const selectMode = next => {
    setSearchingTerm(next);
    onModeChange?.(next);
  };

  useEffect(() => {
    async function search() {
      if (!searchTerm) {
        setSearchResults([]);
        return;
      }

      const response = await fileSystem.searchFiles(projectRoot, searchTerm, searchingTerm);
      setSearchResults(response.results ?? []);
    }

    search();
  }, [searchTerm, projectRoot, searchingTerm]);

  function formatSearchResult(result) {
    // Remove all whitespace from the result name
    const name = result?.name?.replace(/\s+/g, '') ?? '';

    // Only highlight when searching code with a non-empty term
    if (searchingTerm !== 'code' || !searchTerm) {
      return name;
    }

    // Escape regex metacharacters so a term like "foo(" doesn't throw
    const escaped = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escaped})`, 'gi');

    // split() with a capturing group keeps the matches at odd indexes
    return name.split(regex).map((part, i) =>
      i % 2 === 1 ? (
        <Text key={i} style={styles.highlight}>{part}</Text>
      ) : (
        part
      ),
    );
  }

  return (
    <ScrollView style={styles.editor}>
      <View style={styles.searchOptions}>
        <Pressable style={[styles.searchOption, searchingTerm === 'code' && styles.activeSearchOption]} onPress={() => selectMode('code')}>
          <Text style={[styles.searchOptionText, searchingTerm === 'code' && styles.activeSearchOptionText]}>Code</Text>
        </Pressable>

        <Pressable style={[styles.searchOption, searchingTerm === 'files' && styles.activeSearchOption]} onPress={() => selectMode('files')}>
          <Text style={[styles.searchOptionText, searchingTerm === 'files' && styles.activeSearchOptionText]}>Files</Text>
        </Pressable>
      </View>

      <TextInput ref={inputRef} style={styles.input} placeholder="Looking for something?" enableFocusRing={false} value={searchTerm} onChangeText={setSearchTerm} />

      {searchResults.map((result, index) => (
        <Pressable key={index} onPress={() => onOpenFile(result.path, result.line ? {line: result.line, column: result.column} : null)} style={styles.resultContainer}>
          <Text style={styles.resultText} lineBreakMode="tail" numberOfLines={1}>{formatSearchResult(result)}</Text>
          <Text style={[styles.resultText, styles.resultTextSmall]}>{result.path}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const createStyles = () => StyleSheet.create({
  editor: {
    backgroundColor: useColor('surface-at-2'),
    marginBottom: 16,
    marginTop: 16,
    padding: 16,
    borderRadius: 16,
    flex: 1,
  },
  input: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: useColor('surface-at-2'),
  },
  searchOptions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    backgroundColor: useColor('surface-at-2'),
    gap: 8,
    borderRadius: 100,
    padding: 8,
  },
  searchOption: {
    padding: 8,
    borderRadius: 100,
    flex: 1,
    textAlign: 'center',
    justifyContent: 'center',
    alignItems: 'center',
  },
  resultText: {
    borderRadius: 8,
    color: useColor('on-surface'),
  },
  highlight: {
    backgroundColor: useColor('primary-container'),
    color: useColor('on-primary-container'),
  },
  resultTextSmall: {
    fontSize: 12,
    color: useColor('on-surface-variant'),
  },
  resultContainer: {
    marginVertical: 8,
    backgroundColor: useColor('surface-at-2'),
    padding: 8,
    borderRadius: 8,
    gap: 4,
  },
  activeSearchOption: {
    backgroundColor: useColor('primary-container'),
  },
  searchOptionText: {
    textAlign: 'center',
    color: useColor('on-surface'),
  },
  activeSearchOptionText: {
    color: useColor('on-primary-container'),
  },
});
