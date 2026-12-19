import { useState } from "react";
import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";

export function Field<T extends FieldValues>(props: {
  control: Control<T>; name: Path<T>; label: string; secure?: boolean; error?: string;
} & Pick<TextInputProps, "keyboardType" | "autoCapitalize" | "autoComplete" | "textContentType">) {
  const { control, name, label, secure, error, ...input } = props;
  const [visible, setVisible] = useState(false);
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <View style={s.row}>
        <Controller control={control} name={name} render={({ field }) => (
          <TextInput style={[s.input, { flex: 1 }]} value={field.value as string ?? ""} onChangeText={field.onChange} onBlur={field.onBlur}
            secureTextEntry={secure && !visible} autoCorrect={false} accessibilityLabel={label} {...input} />
        )} />
        {secure && (
          <Pressable style={s.ghost} onPress={() => setVisible((v) => !v)} accessibilityRole="button"
            accessibilityLabel={visible ? "Hide password" : "Show password"}>
            <Text>{visible ? "Hide" : "Show"}</Text>
          </Pressable>
        )}
      </View>
      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

export function Button(p: { title: string; onPress: () => void; loading?: boolean; variant?: "primary" | "ghost" }) {
  return (
    <Pressable onPress={p.onPress} disabled={p.loading} style={[p.variant === "ghost" ? s.ghost : s.button, p.loading && { opacity: 0.6 }]} accessibilityRole="button">
      {p.loading ? <ActivityIndicator color={p.variant === "ghost" ? "#000" : "#fff"} /> : <Text style={p.variant === "ghost" ? undefined : s.buttonText}>{p.title}</Text>}
    </Pressable>
  );
}
export const ErrorText = ({ children }: { children?: string | null }) => (children ? <Text style={s.error} accessibilityRole="alert">{children}</Text> : null);
export const NoticeText = ({ children }: { children?: string | null }) => (children ? <Text style={s.notice}>{children}</Text> : null);
export const Screen = ({ children }: { children: React.ReactNode }) => <View style={s.screen}>{children}</View>;
export const Title = ({ children }: { children: string }) => <Text style={s.title}>{children}</Text>;

const s = StyleSheet.create({
  screen: { flex: 1, padding: 20, justifyContent: "center", gap: 12 },
  title: { fontSize: 24, fontWeight: "700", marginBottom: 4 },
  field: { gap: 4 }, label: { fontWeight: "600" }, row: { flexDirection: "row", gap: 8 },
  input: { borderWidth: 1, borderColor: "#8886", borderRadius: 8, padding: 12, fontSize: 16 },
  button: { backgroundColor: "#2f6fed", borderRadius: 8, padding: 14, alignItems: "center" }, buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  ghost: { borderWidth: 1, borderColor: "#8886", borderRadius: 8, padding: 12, alignItems: "center", justifyContent: "center" },
  error: { color: "#c0262d" }, notice: { backgroundColor: "#2f6fed22", padding: 10, borderRadius: 8 },
});
