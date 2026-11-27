// C++17. A borrowed pointer can move without moving or copying its owner.
#include <array>
#include <iostream>

// If the contract holds, write the second element's address into the caller's slot.
bool select_second(int** slot, int* base, std::size_t count) {
  if (slot == nullptr || base == nullptr || count < 2) return false;
  *slot = base + 1;
  return true;
}

int main() {
  std::array<int, 3> samples{8, 13, 21};
  int* cursor = samples.data();
  int* old_cursor = cursor;
  int** slot = &cursor;

  if (!select_second(slot, samples.data(), samples.size())) return 1;
  if (cursor != &samples[1] || old_cursor != &samples[0]) return 1;
  *cursor += 2;
  if (samples[1] != 15 || *old_cursor != 8) return 1;

  // The function leaves the existing pointer intact when the range is too short.
  if (select_second(slot, samples.data(), 1) || cursor != &samples[1]) return 1;
  std::cout << "slot " << static_cast<void*>(slot)
            << ", element " << static_cast<void*>(cursor)
            << ", offset " << cursor - samples.data()
            << ", value " << *cursor << '\n';
  std::cout << "PASS\n";
}
