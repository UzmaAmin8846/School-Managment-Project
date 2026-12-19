// PLACEHOLDER student entry point. Replace with the real student dashboard in a later phase.
import { Text } from "react-native";
import { useAuth } from "@school/shared";
import { Button, Screen, Title } from "../../src/components/ui";

export default function StudentEntry() {
  const { user, signOut } = useAuth();
  return (
    <Screen>
      <Title>Student entry point</Title>
      <Text>Signed in as {user?.fullName} ({user?.role}){user?.rollNumber ? " · Roll " + user.rollNumber : ""}</Text>
      <Text style={{ opacity: 0.7 }}>Dashboard intentionally not built yet.</Text>
      <Button title="Sign out" onPress={() => void signOut()} />
    </Screen>
  );
}
