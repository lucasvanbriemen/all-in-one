import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import { useColor } from '../theme';

export function ListItem({item, isSelected, onPress}) {
  const styles = createStyles();

  return (
    <Pressable onPress={onPress} style={[styles.card, isSelected && styles.card.isSelected]}>
      <Image source={{uri: item.sender_image_url}} style={{width: 32, height: 32, borderRadius: 16, marginRight: 8}} />
      <View style={styles.textContainer}>
        <Text style={styles.title}>{item.subject}</Text>
        <Text style={styles.subtitle}>{item.sender_name}</Text>
      </View>
    </Pressable>
  );
}

const createStyles = () => StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 16,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: useColor("surface-at-1"),
    borderWidth: 1,
    borderColor: useColor("outline-variant"),

    isSelected: {
      borderWidth: 2,
      padding: 15,

      backgroundColor: useColor("primary-container"),
      borderColor: useColor("primary"),
    }
  },
  textContainer: {
    flex: 1,

    title: {
      flex: 1,
      fontSize: 18,
      color: useColor("on-primary-container"),

      isSelected: {
        color: useColor("primary"),
      }
    },
    subtitle: {
      fontSize: 16,
      color: useColor("secondary"),

      isSelected: {
        color: useColor("primary"),
      }
    }
  },
});
