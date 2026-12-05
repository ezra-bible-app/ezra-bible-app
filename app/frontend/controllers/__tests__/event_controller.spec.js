/* This file is part of Ezra Bible App.

   Copyright (C) 2019 - 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version.

   Ezra Bible App is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.

   You should have received a copy of the GNU General Public License
   along with Ezra Bible App. See the file LICENSE.
   If not, see <http://www.gnu.org/licenses/>. */

const eventController = require('../event_controller.js');

const  TEST_EVENT = 'on-test-event';


describe('eventController', ()=> {
  
  var subscription;

  var simpleMock = null;

  beforeEach(() => {
    simpleMock = jest.fn();
    subscription = eventController.subscribe(TEST_EVENT, simpleMock);
  });

  afterEach(() => {
    subscription.remove();
    simpleMock = null;
  });
  
  it('calls the callback after publishing', () => {
    eventController.publish(TEST_EVENT);

    expect(simpleMock.mock.calls.length).toBe(1);

    eventController.publish(TEST_EVENT);
    eventController.publish(TEST_EVENT, 'some payload');

    expect(simpleMock.mock.calls.length).toBe(3);
    expect(simpleMock.mock.calls[2][0]).toBe('some payload');
  });

  it('doesn\'t call the callback if it\'s not subscribed to the event', () => {
    eventController.publish('some-other-event');

    expect(simpleMock.mock.calls.length).toBe(0);
  });

  it('calls async callback', async () => {
    const asyncSubscription = eventController.subscribe('test-async', async () => {
      return new Promise(resolve => {
        setTimeout(()=> {
          simpleMock();
          resolve();
        }, 500);
      });
    });

    await eventController.publishAsync('test-async');

    expect(simpleMock.mock.calls.length).toBe(1);

    asyncSubscription.remove();
  });

  it('unsubscribes all callbacks', () => {
    eventController.unsubscribeAll(TEST_EVENT);
    eventController.publish(TEST_EVENT);

    expect(simpleMock.mock.calls.length).toBe(0);
  });

  it('unsubscribes all callbacks with RegExp', () => {
    eventController.unsubscribeAll(/on-test.*/i);
    eventController.publish(TEST_EVENT);

    expect(simpleMock.mock.calls.length).toBe(0);
  });
});