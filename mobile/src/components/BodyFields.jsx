import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { bmiCategory, calculateBmi, parseBodyDetails } from '@lib/members.js';
import { Badge, Field, Hint } from '@/components/ui';
import { cmToFeetText, feetToCm } from '@/lib/format';
import { colors } from '@/theme';

/** Weight and height (cm or feet) with the BMI worked out as you type. */
export default function BodyFields({ weightKg, heightCm, onWeight, onHeight, optional }) {
  const [unit, setUnit] = useState('cm'); // 'cm' | 'ft'
  const [feetText, setFeetText] = useState('');
  const feet = unit === 'ft' && feetText.trim() ? feetToCm(feetText) : null;

  const changeFeet = (text) => {
    setFeetText(text);
    const parsed = text.trim() ? feetToCm(text) : null;
    // An unreadable value is passed on as typed so the form's own height check reports it.
    onHeight(parsed ? String(parsed.cm) : text.trim());
  };

  const toggleUnit = () => {
    if (unit === 'cm') setFeetText(heightCm ? cmToFeetText(heightCm) : '');
    setUnit(unit === 'cm' ? 'ft' : 'cm');
  };

  const body = parseBodyDetails({ weightKg, heightCm });
  const bmi = body.errors.length === 0 ? calculateBmi(body.weightKg, body.heightCm) : null;
  const group = bmiCategory(bmi);

  return (
    <>
      <Field label="Weight (kg)" optional={optional} value={weightKg} onChangeText={onWeight} keyboardType="decimal-pad" placeholder="e.g. 70" />
      <Field
        label={unit === 'cm' ? 'Height (cm)' : 'Height (feet and inches)'}
        optional={optional}
        value={unit === 'cm' ? heightCm : feetText}
        onChangeText={unit === 'cm' ? onHeight : changeFeet}
        keyboardType="decimal-pad"
        placeholder={unit === 'cm' ? 'e.g. 170' : 'e.g. 5.9'}
        hint={feet ? `${feet.feet} ft ${feet.inches} in = ${feet.cm} cm` : ''}
        right={(
          <Pressable onPress={toggleUnit} style={own.unit} accessibilityRole="button" accessibilityLabel="Switch height unit">
            <Text style={own.unitText}>{unit === 'cm' ? 'cm ⇄ ft' : 'ft ⇄ cm'}</Text>
          </Pressable>
        )}
      />
      {body.errors.length > 0 && <Hint tone="bad">{body.errors[0]}</Hint>}
      {bmi !== null && (
        <View style={own.bmi}>
          <Text style={own.bmiText}>BMI {bmi}</Text>
          <Badge kind={group.key} label={group.label} />
        </View>
      )}
    </>
  );
}

const own = StyleSheet.create({
  unit: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: '#fff' },
  unitText: { color: colors.text, fontWeight: '600', fontSize: 13 },
  bmi: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bmiText: { fontSize: 16, fontWeight: '700', color: colors.text },
});
