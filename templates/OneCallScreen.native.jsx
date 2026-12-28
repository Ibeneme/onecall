import { useEffect, useState } from 'react';
import { AppState, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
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
  media_connection_failed: 'The call could not connect. A firewall may be blocking it.',
  microphone_lost: 'The microphone stopped working.',
};
const explain = (error) => errors[error.code]
  ?? (error.name === 'NotAllowedError' ? 'Allow the microphone, and the camera for video, then try again.' : error.message);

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
  const {
    status, userId, call, messages, reads, unread, typing, online, error, media,
    startCall, accept, end, toggleMute, toggleCamera, sendMessage, loadMessages, markRead, sendTyping, watchUsers,
  } = useOneCall({ serverUrl, authToken });
  const [peer, setPeer] = useState('');
  const [text, setText] = useState('');
  const ringingMe = call?.incoming && call.state === 'ringing';
  const ready = status === 'online';

  // Show whether the person in the User box is online. Waits for a pause in typing.
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => watchUsers(peer ? [peer] : []), 400);
    return () => clearTimeout(timer);
  }, [peer, ready]);

  // Mark this person's messages as read, once the app is actually being looked at.
  const unreadHere = unread[peer];
  useEffect(() => {
    if (!unreadHere || !ready) return;
    const read = () => { if (AppState.currentState === 'active') markRead(peer); };
    read();
    const listener = AppState.addEventListener('change', read);
    return () => listener.remove();
  }, [peer, unreadHere, ready]);

  const others = Object.entries(unread).filter(([user]) => user !== peer);

  const submit = async () => { if (await sendMessage(peer, text)) setText(''); };

  return (
    <KeyboardAvoidingView className="flex-1 gap-3 bg-white p-4" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Text className="text-lg font-semibold text-gray-900" accessibilityLiveRegion="polite">
        {call ? `${call.incoming ? (call.video ? 'Video call from' : 'Call from') : 'Calling'} ${call.peer}: ${call.state}` : `Status: ${status}`}
      </Text>
      {error && <Text className="text-base text-red-700" accessibilityRole="alert">{explain(error)}</Text>}

      <View className="flex-row gap-2">
        {call ? (
          <>
            {ringingMe && <Button title="Accept" color="bg-emerald-700" onPress={accept} />}
            {!ringingMe && <Button title={call.muted ? 'Unmute' : 'Mute'} selected={call.muted} onPress={toggleMute} />}
            {(call.state === 'connected' || call.state === 'reconnecting') && <Button title={call.camera ? 'Camera off' : 'Camera on'} selected={call.camera} onPress={toggleCamera} />}
            <Button title={ringingMe ? 'Reject' : 'Hang up'} color="bg-red-700" onPress={end} />
          </>
        ) : (
          <>
            <TextInput
              className={input} value={peer} onChangeText={setPeer} accessibilityLabel="User"
              placeholder="User to call" placeholderTextColor="#6b7280" autoCapitalize="none" autoCorrect={false}
            />
            <Button title="Call" color="bg-emerald-700" disabled={!peer || !ready} onPress={() => startCall(peer)} />
            <Button title="Video" disabled={!peer || !ready} onPress={() => startCall(peer, { video: true })} />
          </>
        )}
      </View>

      {media}
      {peer && peer in online && (
        <Text className="text-sm text-gray-700">{peer} is {typing[peer] ? 'typing…' : online[peer] ? 'online' : 'offline'}</Text>
      )}
      {others.length > 0 && (
        <View className="flex-row flex-wrap gap-2">
          {others.map(([user, count]) => <Button key={user} title={`${user}: ${count} unread`} onPress={() => setPeer(user)} />)}
        </View>
      )}
      <FlatList
        className="flex-1" data={messages} extraData={reads} keyExtractor={(m) => m.id}
        ListHeaderComponent={peer && ready ? <Button title="Load earlier messages" onPress={() => loadMessages(peer, { before: messages[0]?.at })} /> : null}
        ListEmptyComponent={<Text className="text-sm text-gray-600">No messages yet.</Text>}
        renderItem={({ item }) => (
          <View className={`mb-3 max-w-[85%] ${item.from === userId ? 'items-end self-end' : 'self-start'}`}>
            <Text className="text-sm text-gray-600">{item.from === userId ? `To ${item.to}` : item.from}</Text>
            <Text className="text-base text-gray-900">{item.text}</Text>
            {item.from === userId && reads[item.to] >= item.at && <Text className="text-sm text-gray-600">Read</Text>}
          </View>
        )}
      />
      <View className="flex-row gap-2">
        <TextInput
          className={input} value={text} onChangeText={(value) => { setText(value); if (peer) sendTyping(peer); }} accessibilityLabel="Message"
          placeholder="Message" placeholderTextColor="#6b7280" maxLength={4000}
        />
        <Button title="Send" disabled={!peer || !text.trim() || !ready} onPress={submit} />
      </View>
    </KeyboardAvoidingView>
  );
}
