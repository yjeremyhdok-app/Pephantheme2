let _userId: string = "guest";

export function setGlobalUserId(id: string) {
  _userId = id;
}

export function getGlobalUserId(): string {
  return _userId;
}
