import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import { useColor } from '../theme';
import { Avatar } from '../messages/Avatar';

export function ListItem({title, subtitle, image_url, isSelected, onPress, badge}) {
  const styles = createStyles();

  return (
    <Pressable onPress={onPress} style={[styles.card, isSelected && styles.card.isSelected]}>
      <Avatar name={title} uri={image_url} style={styles.card.image} />
      
      <View style={styles.textContainer}>
        <Text style={[styles.textContainer.title, isSelected && styles.textContainer.title.isSelected]} numberOfLines={2}>{title}</Text>
        <Text style={[styles.textContainer.subtitle, isSelected && styles.textContainer.subtitle.isSelected]} numberOfLines={1}>{subtitle}</Text>
      </View>

      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const createStyles = () => StyleSheet.create({
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: useColor("primary"),
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: useColor("on-primary"),
  },
  card: {
    padding: 16,
    borderRadius: 16,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: useColor("surface-at-1"),
    borderWidth: 1,
    borderColor: useColor("outline-variant"),

    image: {
      width: 32,
      height: 32,
      borderRadius: 16,
    },

    isSelected: {
      borderWidth: 2,
      padding: 15,

      backgroundColor: useColor("primary-container"),
      borderColor: useColor("primary"),
    }
  },
  textContainer: {
    flex: 1,
    gap: 4,

    title: {
      flex: 1,
      fontSize: 16,
      fontWeight: 'bold',
      color: useColor("on-surface-variant"),

      isSelected: {
        color: useColor("on-primary-container"),
      }
    },
    subtitle: {
      fontSize: 14,
      color: useColor("secondary"),

      isSelected: {
        color: useColor("on-primary-container"),
        opacity: 0.8,
      }
    }
  },
});
