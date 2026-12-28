import './global.css';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import OneCallScreen from './OneCallScreen';

// Your computer's address on your Wi-Fi. A phone cannot reach "localhost" on your computer.
const SERVER_URL = 'http://__HOST__:3001';

export default function App() {
  const [name, setName] = useState('');
  // While testing, the name is the token. In a real app, pass your signed-in user's token instead.
  const [token, setToken] = useState(null);
  const signIn = () => { if (name.trim()) setToken(name.trim()); };

  return (
    <View className="flex-1 bg-white pb-6 pt-16">
      {token ? <OneCallScreen serverUrl={SERVER_URL} authToken={token} /> : (
        <View className="gap-4 p-4">
          <Text className="text-2xl font-semibold text-gray-900">Who are you?</Text>
          <TextInput
            className="min-h-[46px] rounded-lg border border-gray-500 px-3 text-base leading-5 text-gray-900"
            value={name} onChangeText={setName} accessibilityLabel="Your name"
            placeholder="Your name" placeholderTextColor="#6b7280"
            autoCapitalize="none" autoCorrect={false} returnKeyType="done" onSubmitEditing={signIn}
          />
          <Pressable accessibilityRole="button" className="min-h-[46px] items-center justify-center rounded-lg bg-emerald-700" onPress={signIn}>
            <Text className="text-base font-semibold text-white">Continue</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
