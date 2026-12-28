import { useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useOneCall } from 'onecall-kit/react-native';

const errors = {
  offline: 'That user is offline.',
  busy: 'That user is on another call.',
  in_call: 'You are already in a call.',
  not_allowed: 'You cannot contact that user.',
  rate_limited: 'Too many attempts. Wait a minute and try again.',
  unauthorized: 'Your sign-in was refused.',
  connection_failed: 'Could not reach the server. Is it running, and is the address right?',
  connection_lost: 'The connection dropped. Try again once you are back online.',
  audio_connection_failed: 'The call could not connect. A firewall may be blocking it.',
  microphone_lost: 'The microphone stopped working.',
};
const explain = (error) => errors[error.code]
  ?? (error.name === 'NotAllowedError' ? 'Allow microphone access to make calls.' : error.message);

const input = 'min-h-[46px] flex-1 rounded-lg border border-gray-500 px-3 text-base leading-5 text-gray-900';

function Button({ title, color = 'bg-gray-700', disabled, selected, onPress }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress}
      className={`min-h-[46px] items-center justify-center rounded-lg px-5 ${selected ? 'bg-gray-950' : color} ${disabled ? 'opacity-45' : ''}`}
    >
      <Text className="text-base font-semibold text-white">{title}</Text>
    </Pressable>
  );
}

// Styled with NativeWind 4.
// Example: <OneCallScreen serverUrl="http://192.168.1.20:3001" authToken={token} />
export default function OneCallScreen({ serverUrl, authToken }) {
  const { status, userId, call, messages, error, startCall, accept, end, toggleMute, sendMessage, loadMessages, audio } =
    useOneCall({ serverUrl, authToken });
  const [peer, setPeer] = useState('');
  const [text, setText] = useState('');
  const ringingMe = call?.incoming && call.state === 'ringing';
  const online = status === 'online';

  const submit = async () => { if (await sendMessage(peer, text)) setText(''); };

  return (
    <KeyboardAvoidingView className="flex-1 gap-3 bg-white p-4" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {audio}
      <Text className="text-lg font-semibold text-gray-900" accessibilityLiveRegion="polite">
        {call ? `${call.incoming ? 'Call from' : 'Calling'} ${call.peer}: ${call.state}` : `Status: ${status}`}
      </Text>
      {error && <Text className="text-base text-red-700" accessibilityRole="alert">{explain(error)}</Text>}

      <View className="flex-row gap-2">
        {call ? (
          <>
            {ringingMe && <Button title="Accept" color="bg-emerald-700" onPress={accept} />}
            {!ringingMe && <Button title={call.muted ? 'Unmute' : 'Mute'} selected={call.muted} onPress={toggleMute} />}
            <Button title={ringingMe ? 'Reject' : 'Hang up'} color="bg-red-700" onPress={end} />
          </>
        ) : (
          <>
            <TextInput
              className={input} value={peer} onChangeText={setPeer} accessibilityLabel="User"
              placeholder="User to call" placeholderTextColor="#6b7280" autoCapitalize="none" autoCorrect={false}
            />
            <Button title="Call" color="bg-emerald-700" disabled={!peer || !online} onPress={() => startCall(peer)} />
          </>
        )}
      </View>

      <FlatList
        className="flex-1" data={messages} keyExtractor={(m) => m.id}
        ListHeaderComponent={peer && online ? <Button title="Load earlier messages" onPress={() => loadMessages(peer, { before: messages[0]?.at })} /> : null}
        ListEmptyComponent={<Text className="text-sm text-gray-600">No messages yet.</Text>}
        renderItem={({ item }) => (
          <View className={`mb-3 max-w-[85%] ${item.from === userId ? 'items-end self-end' : 'self-start'}`}>
            <Text className="text-sm text-gray-600">{item.from === userId ? `To ${item.to}` : item.from}</Text>
            <Text className="text-base text-gray-900">{item.text}</Text>
          </View>
        )}
      />
      <View className="flex-row gap-2">
        <TextInput
          className={input} value={text} onChangeText={setText} accessibilityLabel="Message"
          placeholder="Message" placeholderTextColor="#6b7280" maxLength={4000}
        />
        <Button title="Send" disabled={!peer || !text.trim() || !online} onPress={submit} />
      </View>
    </KeyboardAvoidingView>
  );
}
