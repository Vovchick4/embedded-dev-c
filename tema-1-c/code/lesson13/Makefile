# Урок 13. Makefile міні-проєкту "телеметрія дрона".
#   make            - зібрати drone_app і drone_tests (у папку build-make/)
#   make test       - зібрати і запустити тести
#   make clean      - видалити все зібране
#   make CC=clang   - зібрати іншим компілятором

CC      = gcc
CFLAGS  = -std=c11 -Wall -Wextra -Iinclude -MMD -MP
LDFLAGS =
LDLIBS  = -lm

# TODO (вправа 5): якщо make запущено як "make SANITIZE=1", додай до CFLAGS
#   -g -fsanitize=address,undefined, а до LDFLAGS - -fsanitize=address,undefined
#   (конструкція ifeq ($(SANITIZE),1) ... endif, див. урок 13)

BUILD   = build-make

# Код бібліотеки: усе, крім main(). TODO (вправа 6): додай src/geo.c
LIB_SRC = src/battery.c src/telemetry.c
LIB_OBJ = $(LIB_SRC:src/%.c=$(BUILD)/%.o)

APP     = $(BUILD)/drone_app
TESTS   = $(BUILD)/drone_tests

all: $(APP) $(TESTS)

# Ціль: залежності
#	команда (рядок команди починається з TAB!)
$(APP): $(BUILD)/main.o $(LIB_OBJ)
	$(CC) $(LDFLAGS) $^ -o $@ $(LDLIBS)

$(TESTS): $(BUILD)/test_main.o $(LIB_OBJ)
	$(CC) $(LDFLAGS) $^ -o $@ $(LDLIBS)

# Шаблонне правило: як з будь-якого src/X.c отримати build-make/X.o
$(BUILD)/%.o: src/%.c | $(BUILD)
	$(CC) $(CFLAGS) -c $< -o $@

$(BUILD)/%.o: tests/%.c | $(BUILD)
	$(CC) $(CFLAGS) -c $< -o $@

$(BUILD):
	mkdir -p $(BUILD)

test: $(TESTS)
	./$(TESTS)

clean:
	rm -rf $(BUILD)

.PHONY: all test clean

# Файли .d (їх створює -MMD) кажуть make, від яких .h залежить кожен .o
-include $(wildcard $(BUILD)/*.d)
