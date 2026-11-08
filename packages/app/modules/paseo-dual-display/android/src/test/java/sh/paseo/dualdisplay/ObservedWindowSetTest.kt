package sh.paseo.dualdisplay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ObservedWindowSetTest {
  private class FakeWindow(val name: String) {
    override fun toString(): String = name
  }

  @Test
  fun `releasing a window that is no longer current still removes it`() {
    // L2: the old activity is destroyed after the new one resumed. Its own window must come out,
    // otherwise the wrapped callback keeps the dead activity reachable and keeps sinking keys.
    val set = ObservedWindowSet<FakeWindow>()
    val oldWindow = FakeWindow("old")
    val newWindow = FakeWindow("new")

    set.add(oldWindow)
    set.add(newWindow)
    assertEquals(2, set.size)

    assertTrue(set.remove(oldWindow))
    assertEquals(1, set.size)
    assertEquals(listOf(newWindow), set.snapshot())
  }

  @Test
  fun `ten home-and-return cycles do not grow the observed set`() {
    // V5's invariant, at the level the router owns it.
    val set = ObservedWindowSet<FakeWindow>()
    var window = FakeWindow("activity-0")
    set.add(window)

    repeat(10) { cycle ->
      val next = FakeWindow("activity-${cycle + 1}")
      set.add(next)
      assertTrue(set.remove(window))
      window = next
      assertEquals(1, set.size)
    }
  }

  @Test
  fun `identity decides membership, not equality`() {
    // Two activities can produce windows that compare equal; wrapping one must not make the other
    // look observed or get released by mistake.
    val set = ObservedWindowSet<FakeWindow>()
    val first = FakeWindow("same")
    val second = FakeWindow("same")

    assertTrue(set.add(first))
    assertTrue(set.add(second))
    assertEquals(2, set.size)

    assertTrue(set.remove(first))
    assertFalse(set.remove(first))
    assertEquals(listOf(second), set.snapshot())
  }
}
