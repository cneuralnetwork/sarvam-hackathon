import { Button, Empty, Screen } from '@/components/ui';

export default function NotFound() {
  return (
    <Screen low>
      <Empty title="Not here" action={<Button href="/recipes">See your recipes</Button>}>This page doesn’t exist, or the recipe was deleted.</Empty>
    </Screen>
  );
}
