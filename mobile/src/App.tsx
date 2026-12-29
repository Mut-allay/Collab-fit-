import { SafeAreaProvider } from "react-native-safe-area-context";
import { WebApp } from "./WebApp";

export default function App() {
  return (
    <SafeAreaProvider>
      <WebApp />
    </SafeAreaProvider>
  );
}
