import { useUserStore } from '../store/index.js';

export default function UserCard({ user, onSelect }) {
  const isOnline = useUserStore((state) => (
    state.onlineUsersLoaded ? state.onlineUsers.has(String(user._id)) : user.isOnline
  ));

  return (
    <div
      onClick={() => onSelect(user)}
      className="p-4 border rounded-lg hover:shadow-md cursor-pointer transition"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {user.profilePicture ? (
            <img
              src={user.profilePicture}
              alt={user.username}
              className="w-10 h-10 rounded-full"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-primary text-white flex items-center justify-center font-bold">
              {user.username[0].toUpperCase()}
            </div>
          )}
          <div>
            <h3 className="font-semibold">{user.username}</h3>
          </div>
        </div>
        <div
          className={`w-3 h-3 rounded-full ${
            isOnline ? 'bg-green-500' : 'bg-gray-300'
          }`}
          title={isOnline ? 'Online' : 'Offline'}
          aria-label={isOnline ? 'Online' : 'Offline'}
        />
      </div>
      {user.bio && <p className="text-sm text-textSecondary mt-2">{user.bio}</p>}
    </div>
  );
}
