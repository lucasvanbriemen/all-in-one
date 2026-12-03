import {Button, Pressable, StyleSheet, Text, View, Image, useColorScheme} from 'react-native';
import { useApi } from '../useApi';

import {useAppContext} from '../../context/AppContext';
import {useColor} from '../theme';

export function GitPage() {
  const { get, set } = useAppContext()
  const styles = createStyles();
  const scheme = useColorScheme() ?? 'light';

  const { data: organizations = [] } = useApi('/github/organizations')

  function itemDescription(item) {
    let description = item.description || 'No description available';
    return {text: description, hasDescription: !!item.description};
  }

  return (
    <View>
      {organizations.map(org => (
        <View key={org.id} style={styles.orgContainer}>
          <Image
            source={{uri: scheme === 'dark' ? org.banner_dark_url : org.banner_light_url}}
            style={[StyleSheet.absoluteFill, styles.orgContainer.banner]}
            resizeMode="cover"
          />

          <View style={styles.orgContainer.topContainer}>
            <Image source={{uri: org.avatar_url}} style={styles.orgContainer.topContainer.avatar} />
            
            <View>
              <Text style={styles.orgContainer.topContainer.title}>{org.name}</Text>
              <Text style={[styles.orgContainer.topContainer.subtitle, !itemDescription(org).hasDescription && styles.orgContainer.topContainer.subtitle.isPlaceholder]}>{itemDescription(org).text}</Text>
            </View>
          </View>

          <View style={styles.repoListing}>
            {org.repositories.map(repo => (
              <View key={repo.id} style={styles.repoListing.repoItem}>
                <Text style={styles.repoListing.repoItem.title}>{repo.name}</Text>
                <Text style={[!itemDescription(repo).hasDescription && styles.repoListing.repoItem.isPlaceholder]}>{itemDescription(repo).text}</Text>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const createStyles = () => StyleSheet.create({
  orgContainer: {
    marginBottom: 16,
    padding: 16,
    borderRadius: 32,
    backgroundColor: useColor('surface'),
    width: '50%',
    borderWidth: 1,
    borderColor: useColor('outline'),
    overflow: 'hidden',
    flexDirection: 'column',
    gap: 16,
    
    banner: {
      opacity: 0.5,
    },

    topContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: useColor('surface'),
      borderRadius: 16,
      padding: 16,
      alignSelf: 'flex-start',
      borderWidth: 1,
      borderColor: useColor('outline'),

      avatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
      },

      title: {
        color: useColor('on-surface'),
        fontSize: 18,
      },

      subtitle: {
        marginTop: 4,
        fontSize: 16,
        color: useColor('on-surface-variant'),

        isPlaceholder: {
          fontStyle: 'italic',
          opacity: 0.75,
        }
      }
    }
  },
  repoListing: {
    display: 'flex',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,

    repoItem: {
      padding: 16,
      borderRadius: 16,
      backgroundColor: useColor('surface-at-2'),
      borderWidth: 1,
      borderColor: useColor('outline-variant'),
      gap: 8,

      title: {
        fontSize: 16,
        fontWeight: 'bold',
        color: useColor('on-surface'),
      },

      isPlaceholder: {
        fontStyle: 'italic',
        opacity: 0.75,
      }
    }
  },
});
