import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { ReceiptFile } from '@/api/money';
import { toReceipt } from '@/features/money/logic';
import { Button, Row, Stack } from '@/ui/components';
import { T } from '@/ui/Text';
import { colors } from '@/ui/theme';

/** Optional receipt: take a photo or pick one; the payment is saved without one too. */
export function ReceiptField({ value, onChange }: { value: ReceiptFile | null; onChange: (r: ReceiptFile | null) => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const pick = async (camera: boolean) => {
    setProblem(null);
    if (camera) {
      // the picker declares the camera permission, so Android asks for it before opening the camera
      const p = await ImagePicker.requestCameraPermissionsAsync();
      if (!p.granted) {
        setProblem('The camera is not allowed for Growtize Pulse. Allow it in the phone’s settings, or choose a photo.');
        return;
      }
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: false };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const a = res.canceled ? undefined : res.assets[0];
    if (!a) return;
    const r = toReceipt(a);
    if (typeof r === 'string') setProblem(r);
    else onChange(r);
  };
  return (
    <Stack gap={8}>
      <T v="sm" b color={colors.fg2}>Receipt (optional)</T>
      {value ? (
        <Row gap={12}>
          <Image source={{ uri: value.uri }} style={{ width: 72, height: 72, borderRadius: 12, backgroundColor: colors.sunk }} accessibilityLabel="The receipt photo" />
          <Stack gap={6} style={{ flex: 1 }}>
            <T v="xs" muted>Attached. It is sent with the payment.</T>
            <Pressable accessibilityRole="button" onPress={() => onChange(null)} hitSlop={8}>
              <T v="sm" b tone="bad">Remove the photo</T>
            </Pressable>
          </Stack>
        </Row>
      ) : (
        <Row gap={10}>
          <View style={{ flex: 1 }}>
            <Button title="Take a photo" icon="camera" kind="secondary" full onPress={() => void pick(true)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Choose a photo" kind="secondary" full onPress={() => void pick(false)} />
          </View>
        </Row>
      )}
      {problem ? <T v="xs" b tone="bad">{problem}</T> : null}
    </Stack>
  );
}
