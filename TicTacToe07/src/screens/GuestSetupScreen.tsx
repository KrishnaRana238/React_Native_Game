import React, { useState } from 'react';
import { Text } from 'react-native';
import { useApp } from '../context/AppContext';
import { AppButton, AvatarPicker, BackHeader, Field, Label, Screen, Title } from '../components/common/ui';
import { AvatarId, ThemeId } from '../types/models';
import { AVATARS } from '../config/game';

const guestNameParts = ['Bright', 'Clever', 'Cosmic', 'Gentle', 'Lucky', 'Merry', 'Nimble', 'Sunny'];
const generatedGuestName = () => `${guestNameParts[Math.floor(Math.random() * guestNameParts.length)]} ${AVATARS[Math.floor(Math.random() * AVATARS.length)]?.label ?? 'Comet'}`;

export function GuestSetupScreen({ theme, onBack }: { theme: ThemeId; onBack: () => void }): React.JSX.Element {
  const { createGuest } = useApp();
  const [name, setName] = useState(generatedGuestName);
  const [avatar, setAvatar] = useState<AvatarId>(() => AVATARS[Math.floor(Math.random() * AVATARS.length)]?.id ?? 'comet');
  const [error, setError] = useState('');
  return <Screen theme={theme}>
    <BackHeader theme={theme} title="Guest profile" onBack={onBack} />
    <Title theme={theme} subtitle="Edit your suggested name or choose an avatar. Your progress stays on this device.">Welcome, {name || 'friend'}</Title>
    <Label theme={theme}>Display name</Label>
    <Field theme={theme} value={name} onChangeText={setName} maxLength={18} placeholder="Your name" autoCapitalize="words" returnKeyType="done" />
    <Label theme={theme}>Pick an avatar</Label>
    <AvatarPicker theme={theme} selected={avatar} onSelect={setAvatar} />
    {error ? <Text style={{ color: '#ff8078', textAlign: 'center' }}>{error}</Text> : null}
    <AppButton theme={theme} label="Start playing" onPress={() => {
      if (!name.trim()) { setError('Please enter a display name.'); return; }
      void createGuest(name, avatar);
    }} />
  </Screen>;
}
