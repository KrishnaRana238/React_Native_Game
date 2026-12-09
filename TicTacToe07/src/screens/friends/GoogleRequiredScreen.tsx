import React from 'react';
import { AppButton, BackHeader, Card, Label, Screen, Title } from '../../components/common/ui';
import { useApp } from '../../context/AppContext';
import { ThemeId } from '../../types/models';

export function GoogleRequiredScreen({ theme, onBack }: { theme: ThemeId; onBack: () => void }): React.JSX.Element {
  const { signInGoogle, authError } = useApp();
  return <Screen theme={theme}>
    <BackHeader theme={theme} title="Play With Friend" onBack={onBack} />
    <Title theme={theme} subtitle="Private rooms will be available when the secure multiplayer service is ready.">Google account required</Title>
    <Card theme={theme}>
      <Label theme={theme}>Sign in to use private matches</Label>
      <Label theme={theme} muted>Guest accounts cannot create or join private rooms. No room will be created until the online service is available.</Label>
    </Card>
    {authError ? <Label theme={theme} muted>{authError.message}</Label> : null}
    <AppButton theme={theme} label="Sign in with Google" onPress={() => { void signInGoogle(); }} />
    <AppButton theme={theme} label="Back to Home" secondary onPress={onBack} />
  </Screen>;
}
