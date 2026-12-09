import React, { useState } from 'react';
import { Image, Text } from 'react-native';
import { AppButton, AvatarPicker, BackHeader, Card, Field, Label, Screen, Title, avatarEmoji } from '../components/common/ui';
import { useApp } from '../context/AppContext';
import { ThemeId } from '../types/models';
import { PALETTES } from '../theme/theme';

export function ProfileScreen({ theme, onBack, onSignOut }: { theme: ThemeId; onBack: () => void; onSignOut: () => void }): React.JSX.Element {
  const { profile, updateProfile, statistics } = useApp();
  const [name, setName] = useState(profile?.displayName ?? 'Player');
  const palette = PALETTES[theme];
  if (!profile) { return <Screen theme={theme}><AppButton theme={theme} label="Back" onPress={onBack} /></Screen>; }
  return <Screen theme={theme}>
    <BackHeader theme={theme} title="Player profile" onBack={onBack} />
    <Title theme={theme} subtitle={`${profile.provider === 'guest' ? 'Guest account · saved on this device' : profile.provider === 'discord' ? 'Discord account' : 'Google account · profile saved locally'}`}>Your profile</Title>
    {profile.provider === 'discord' && profile.photoUrl
      ? <Image source={{ uri: profile.photoUrl }} style={{ width: 84, height: 84, borderRadius: 42, alignSelf: 'center' }} />
      : <Text style={{ fontSize: 60, textAlign: 'center' }}>{avatarEmoji(profile.avatarId)}</Text>}
    <Label theme={theme}>Display name</Label>
    <Field theme={theme} value={name} onChangeText={setName} maxLength={18} />
    <Label theme={theme} muted>@{profile.username}</Label>
    {profile.discordId ? <Label theme={theme} muted>Discord user ID: {profile.discordId}</Label> : null}
    {profile.email ? <Label theme={theme} muted>{profile.email}</Label> : null}
    <Label theme={theme} muted>Member since {new Date(profile.createdAt).toLocaleDateString()}</Label>
    <Label theme={theme}>Avatar</Label>
    <AvatarPicker theme={theme} selected={profile.avatarId} onSelect={avatarId => { void updateProfile({ avatarId }); }} />
    <Card theme={theme}><Label theme={theme}>Career</Label><Label theme={theme} muted>{statistics.wins} wins · {statistics.losses} losses · {statistics.draws} draws</Label><Label theme={theme} muted>{statistics.winPercentage}% win rate · best streak {statistics.bestWinStreak}</Label></Card>
    <AppButton theme={theme} label="Save display name" onPress={() => { if (name.trim()) { void updateProfile({ displayName: name.trim() }); } }} />
    <AppButton theme={theme} label="Sign out" secondary onPress={onSignOut} />
    <Text style={{ color: palette.muted, textAlign: 'center', fontSize: 12 }}>Your email is only shown on this device and is never included in shared results.</Text>
  </Screen>;
}
