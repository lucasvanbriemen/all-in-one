import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import { useColor } from '../theme';

export function ListItem({item, isSelected, onPress}) {
  const styles = createStyles();

  return (
    <Pressable onPress={onPress} style={[styles.card, isSelected && styles.cardSelected]}>
      <View style={{flexDirection: 'row', alignItems: 'center'}}>
        <Image source={{uri: item.sender_image_url}} style={{width: 32, height: 32, borderRadius: 16, marginRight: 8}} />
        <View>
          <Text style={styles.title}>
            {item.subject}
          </Text>

          <Text style={styles.subtitle}>
            {item.sender_name}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const createStyles = () => StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 16,
    marginTop: 8,
  },
  cardSelected: {
    borderWidth: 2,
    padding: 15,
  },
  title: {
    flex: 1,
    fontSize: 18,
  },
  subtitle: {
    fontSize: 16,
  },
});
