// Хранит локальные секреты в связке ключей macOS и отдаёт их только после Touch ID.
// Собирается командой `npm run vars:save` (scripts/dev-vars.mjs). Запись создаёт сама эта программа, поэтому
// связка доверяет только ей: любая другая программа, и `security` тоже, получит окно с паролем входа.
//
//   touchid set <запись>    значение со стандартного ввода → связка ключей
//   touchid get <запись>    Touch ID, затем значение → стандартный вывод
import Foundation
import LocalAuthentication
import Security

final class Answer { var allowed = false }

let arguments = CommandLine.arguments
guard arguments.count == 3, ["get", "set"].contains(arguments[1]) else {
  FileHandle.standardError.write(Data("usage: touchid get|set <service>\n".utf8))
  exit(2)
}
let service = arguments[2]
let query: [String: Any] = [
  kSecClass as String: kSecClassGenericPassword,
  kSecAttrService as String: service,
  kSecAttrAccount as String: NSUserName(),
]

if arguments[1] == "set" {
  let value = FileHandle.standardInput.readDataToEndOfFile()
  SecItemDelete(query as CFDictionary)
  var item = query
  item[kSecValueData as String] = value
  exit(SecItemAdd(item as CFDictionary, nil) == errSecSuccess ? 0 : 1)
}

// Отпечаток, а где его нет (крышка закрыта, датчик недоступен) — пароль входа.
let context = LAContext()
var unavailable: NSError?
guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &unavailable) else { exit(3) }
let answer = Answer()
let done = DispatchSemaphore(value: 0)
context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "прочитать локальные секреты «\(service)»") { allowed, _ in
  answer.allowed = allowed
  done.signal()
}
done.wait()
guard answer.allowed else { exit(4) }

var read = query
read[kSecReturnData as String] = true
read[kSecMatchLimit as String] = kSecMatchLimitOne
var found: CFTypeRef?
guard SecItemCopyMatching(read as CFDictionary, &found) == errSecSuccess, let value = found as? Data else { exit(5) }
FileHandle.standardOutput.write(value)
