const { describe, it, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');

// Load bot.js into the global scope (attaches globalThis.CheckersBot)
require('../js/bot/bot.js');

const { ComputerOpponent } = globalThis.CheckersBot;

// Helper to create an empty 8x8 board
function createEmptyBoard() {
  return Array.from({ length: 8 }, () => Array(8).fill(null));
}

describe('ComputerOpponent & CheckersBot', () => {
  afterEach(() => {
    // Restore any mocked Math.random calls and clean up global CheckersRules
    mock.restoreAll();
    delete globalThis.CheckersRules;
  });

  describe('Constructor & Difficulty Parsing', () => {
    it('initializes with default values when no arguments are passed', () => {
      const bot = new ComputerOpponent();
      assert.equal(bot.playerName, 'Computer');
      assert.equal(bot.playerColor, 'black');
      assert.equal(bot.playerType, true);
      assert.equal(bot.difficultyLevel, 1);
    });

    it('parses string difficulty levels case-insensitively', () => {
      assert.equal(new ComputerOpponent('AI', 'black', 'easy').difficultyLevel, 1);
      assert.equal(new ComputerOpponent('AI', 'black', 'MEDIUM').difficultyLevel, 2);
      assert.equal(new ComputerOpponent('AI', 'black', 'Hard').difficultyLevel, 3);
    });

    it('defaults unknown strings to level 1 and preserves numeric levels', () => {
      assert.equal(new ComputerOpponent('AI', 'black', 'unknown').difficultyLevel, 1);
      assert.equal(new ComputerOpponent('AI', 'black', 2).difficultyLevel, 2);
      assert.equal(new ComputerOpponent('AI', 'black', 3).difficultyLevel, 3);
    });
  });

  describe('generateMoves()', () => {
    it('returns an empty array if global CheckersRules is missing', () => {
      delete globalThis.CheckersRules;
      const bot = new ComputerOpponent();
      const moves = bot.generateMoves(createEmptyBoard());
      assert.deepEqual(moves, []);
    });

    it('delegates to CheckersRules.legalMoves with the bot color', () => {
      const mockMoves = [{ from: [2, 1], to: [3, 0], capture: false }];
      let receivedArgs = null;

      globalThis.CheckersRules = {
        legalMoves: (board, color) => {
          receivedArgs = { board, color };
          return mockMoves;
        }
      };

      const board = createEmptyBoard();
      const bot = new ComputerOpponent('Bot', 'white');
      const result = bot.generateMoves(board);

      assert.strictEqual(receivedArgs.board, board);
      assert.equal(receivedArgs.color, 'white');
      assert.deepEqual(result, mockMoves);
    });
  });

  describe('evaluateBoard()', () => {
    it('returns 0 for an empty or evenly matched board', () => {
      const bot = new ComputerOpponent('AI', 'black');
      const board = createEmptyBoard();
      assert.equal(bot.evaluateBoard(board), 0);

      board[2][1] = { player: 'black', king: false };
      board[5][0] = { player: 'white', king: false };
      assert.equal(bot.evaluateBoard(board), 0);
    });

    it('weights regular pieces at 1.0 and kings at 2.0 relative to bot color', () => {
      const bot = new ComputerOpponent('AI', 'black');
      const board = createEmptyBoard();

      // Black: 1 regular (1.0) + 1 king (2.0) = +3.0
      board[0][1] = { player: 'black', king: false };
      board[0][3] = { player: 'black', king: true };

      // White: 1 regular (-1.0) + 1 king (-2.0) = -3.0
      board[7][0] = { player: 'white', king: false };

      // Expected: 3.0 - 1.0 = 2.0
      assert.equal(bot.evaluateBoard(board), 2.0);
    });
  });

  describe('chooseMove()', () => {
    const sampleMoves = [
      { from: [2, 1], to: [3, 0], capture: false },
      { from: [2, 3], to: [4, 5], capture: true },
      { from: [2, 5], to: [3, 6], capture: false }
    ];

    it('returns null when legalMoves is null or empty', () => {
      const bot = new ComputerOpponent();
      assert.equal(bot.chooseMove(createEmptyBoard(), null), null);
      assert.equal(bot.chooseMove(createEmptyBoard(), []), null);
    });

    it('Level 1 (Easy): selects a move based on random index', () => {
      const bot = new ComputerOpponent('AI', 'black', 'easy');
      // Force Math.random to pick the last element (index 2)
      mock.method(Math, 'random', () => 0.99);

      const chosen = bot.chooseMove(createEmptyBoard(), sampleMoves);
      assert.deepEqual(chosen, sampleMoves[2]);
    });

    it('Level 2 (Medium): prioritizes capture moves when available', () => {
      const bot = new ComputerOpponent('AI', 'black', 'medium');
      // Even with random returning 0, it should filter to the single capture move
      mock.method(Math, 'random', () => 0);

      const chosen = bot.chooseMove(createEmptyBoard(), sampleMoves);
      assert.equal(chosen.capture, true);
      assert.deepEqual(chosen, sampleMoves[1]);
    });

    it('Level 2 (Medium): falls back to random move when no captures exist', () => {
      const bot = new ComputerOpponent('AI', 'black', 'medium');
      const nonCaptures = [
        { from: [2, 1], to: [3, 0], capture: false },
        { from: [2, 5], to: [3, 6], capture: false }
      ];
      mock.method(Math, 'random', () => 0.75);

      const chosen = bot.chooseMove(createEmptyBoard(), nonCaptures);
      assert.deepEqual(chosen, nonCaptures[1]);
    });

    it('Level 3 (Hard): selects the highest-scoring capture move', () => {
      const bot = new ComputerOpponent('AI', 'black', 'hard');
      const chosen = bot.chooseMove(createEmptyBoard(), sampleMoves);
      assert.equal(chosen.capture, true);
      assert.deepEqual(chosen, sampleMoves[1]);
    });
  });

  describe('Global CheckersBot wrapper', () => {
    it('exposes a static chooseMove helper that defaults to easy difficulty', () => {
      const moves = [
        { from: [2, 1], to: [3, 0], capture: false },
        { from: [2, 3], to: [4, 5], capture: true }
      ];
      // Force index 0; if difficulty defaulted to 'hard' or 'medium', it would pick index 1
      mock.method(Math, 'random', () => 0.1);

      const chosen = globalThis.CheckersBot.chooseMove(createEmptyBoard(), moves);
      assert.deepEqual(chosen, moves[0]);
    });

    it('respects the difficulty parameter passed to CheckersBot.chooseMove', () => {
      const moves = [
        { from: [2, 1], to: [3, 0], capture: false },
        { from: [2, 3], to: [4, 5], capture: true }
      ];
      mock.method(Math, 'random', () => 0.1);

      const chosen = globalThis.CheckersBot.chooseMove(createEmptyBoard(), moves, 'medium');
      assert.deepEqual(chosen, moves[1]);
    });
  });
});